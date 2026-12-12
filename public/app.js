"use strict";

/* =========================================================
   الوليد تكستايل — السكربت المشترك (السلة + الواتساب + الهيدر)
   ========================================================= */

const AL = (window.AL = window.AL || {});

AL.config = {};
AL.products = [];

/* سلة الأمتار مخزنة محلياً: [{ id, meters }] */
const CART_KEY = "alwalied_cart";

/* ===== أدوات مساعدة ===== */
AL.money = function (n) {
  const v = Math.round((Number(n) || 0) * 100) / 100;
  return v.toLocaleString("en-US", { maximumFractionDigits: 2 }) + " ج.م";
};

AL.digits = function (s) {
  return String(s == null ? "" : s).replace(/\D/g, "");
};

AL.waLink = function (text) {
  const num = AL.digits(AL.config.whatsapp || "201012784036");
  const q = text ? "?text=" + encodeURIComponent(text) : "";
  return "https://wa.me/" + num + q;
};

AL.telLink = function (num) {
  let d = AL.digits(num);
  if (d.startsWith("0")) d = "20" + d.slice(1);
  return "tel:+" + d;
};

AL.toast = function (msg, isError) {
  let el = document.querySelector(".toast");
  if (!el) {
    el = document.createElement("div");
    el.className = "toast";
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.classList.toggle("err", !!isError);
  el.classList.add("show");
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.remove("show"), 2600);
};

AL.esc = function (s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
};

/* ===== تحميل البيانات ===== */
AL.loadConfig = async function () {
  try {
    const r = await fetch("/api/config");
    AL.config = await r.json();
  } catch {
    AL.config = {};
  }
  AL.applyConfig();
  return AL.config;
};

AL.loadProducts = async function () {
  if (AL.products.length) return AL.products;
  try {
    const r = await fetch("/api/products");
    AL.products = await r.json();
  } catch {
    AL.products = [];
  }
  return AL.products;
};

/* تطبيق إعدادات الموقع على العناصر المرتبطة بها */
AL.applyConfig = function () {
  const c = AL.config;

  document.querySelectorAll("[data-cfg]").forEach(el => {
    const v = c[el.dataset.cfg];
    if (v) el.textContent = v;
  });

  /* روابط الواتساب */
  document.querySelectorAll("[data-wa]").forEach(el => {
    el.href = AL.waLink(el.dataset.wa || "السلام عليكم، عايز أستفسر عن الأقمشة");
    el.target = "_blank";
    el.rel = "noopener";
  });

  /* أرقام الموبايل */
  document.querySelectorAll("[data-tel]").forEach(el => {
    const num = c[el.dataset.tel] || el.dataset.tel;
    el.href = AL.telLink(num);
  });

  /* السوشيال ميديا */
  document.querySelectorAll("[data-social]").forEach(el => {
    const v = c[el.dataset.social];
    if (v) el.href = v;
    else el.closest("[data-social-wrap]")?.remove();
  });

  /* عناصر تُخفى لو القيمة فاضية */
  document.querySelectorAll("[data-hide-if-empty]").forEach(el => {
    const v = c[el.dataset.hideIfEmpty];
    if (!v) el.hidden = true;
  });

  const year = document.querySelector("[data-year]");
  if (year) year.textContent = new Date().getFullYear();
};

/* ===== السلة ===== */
AL.cart = {
  read() {
    try {
      const raw = JSON.parse(localStorage.getItem(CART_KEY) || "[]");
      return Array.isArray(raw) ? raw : [];
    } catch {
      return [];
    }
  },
  write(items) {
    localStorage.setItem(CART_KEY, JSON.stringify(items));
    AL.cart.render();
    AL.cart.syncBadge();
  },
  add(id, meters) {
    const items = AL.cart.read();
    const found = items.find(i => Number(i.id) === Number(id));
    if (found) found.meters = Number(meters) || found.meters;
    else items.push({ id: Number(id), meters: Number(meters) || 1 });
    AL.cart.write(items);
  },
  setMeters(id, meters) {
    const items = AL.cart.read();
    const found = items.find(i => Number(i.id) === Number(id));
    if (!found) return;
    found.meters = Math.max(0.5, Math.round((Number(meters) || 1) * 100) / 100);
    AL.cart.write(items);
  },
  remove(id) {
    AL.cart.write(AL.cart.read().filter(i => Number(i.id) !== Number(id)));
  },
  clear() {
    AL.cart.write([]);
  },
  count() {
    return AL.cart.read().length;
  },
  lines() {
    const products = AL.products || [];
    return AL.cart.read()
      .map(item => {
        const p = products.find(x => Number(x.id) === Number(item.id));
        if (!p) return null;
        const price = Number(p.price) || 0;
        const meters = Number(item.meters) || 0;
        return { product: p, meters, price, lineTotal: Math.round(price * meters * 100) / 100 };
      })
      .filter(Boolean);
  },
  total() {
    return Math.round(AL.cart.lines().reduce((s, l) => s + l.lineTotal, 0) * 100) / 100;
  },
  syncBadge() {
    const n = AL.cart.count();
    document.querySelectorAll("[data-cart-count]").forEach(el => {
      el.textContent = n;
      el.hidden = n === 0;
    });
  },
  render() {
    const body = document.querySelector("[data-cart-body]");
    const foot = document.querySelector("[data-cart-foot]");
    if (!body) return;

    const lines = AL.cart.lines();
    if (!lines.length) {
      body.innerHTML = `
        <div class="cart-empty">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M6 6h15l-1.5 9h-12z"/><circle cx="9" cy="20" r="1.6"/><circle cx="18" cy="20" r="1.6"/><path d="M6 6 5 3H2"/></svg>
          <p>لسه مضفتش أي قماش.<br>اختار القماش وحدد عدد الأمتار.</p>
        </div>`;
      if (foot) foot.hidden = true;
      return;
    }

    body.innerHTML = lines.map(l => `
      <div class="cart-item">
        <img src="${AL.esc(l.product.img)}" alt="${AL.esc(l.product.name)}" loading="lazy">
        <div>
          <h4>${AL.esc(l.product.name)}</h4>
          <div class="sub">${AL.esc(l.product.code || "")} · ${AL.money(l.price)} / متر</div>
          <div class="meters-field">
            <button type="button" data-cart-dec="${l.product.id}">−</button>
            <input type="number" min="0.5" step="0.5" value="${l.meters}" data-cart-meters="${l.product.id}" aria-label="عدد الأمتار">
            <button type="button" data-cart-inc="${l.product.id}">+</button>
          </div>
        </div>
        <div style="text-align:end">
          <div class="line-total">${AL.money(l.lineTotal)}</div>
          <button class="rm" type="button" data-cart-rm="${l.product.id}">حذف</button>
        </div>
      </div>`).join("");

    if (foot) {
      foot.hidden = false;
      const t = foot.querySelector("[data-cart-total]");
      if (t) t.textContent = AL.money(AL.cart.total());
    }
  }
};

/* أحداث السلة (تفويض الأحداث) */
document.addEventListener("click", e => {
  const inc = e.target.closest("[data-cart-inc]");
  const dec = e.target.closest("[data-cart-dec]");
  const rm = e.target.closest("[data-cart-rm]");

  if (inc) {
    const id = inc.dataset.cartInc;
    const cur = AL.cart.read().find(i => Number(i.id) === Number(id));
    AL.cart.setMeters(id, (Number(cur && cur.meters) || 1) + 1);
  }
  if (dec) {
    const id = dec.dataset.cartDec;
    const cur = AL.cart.read().find(i => Number(i.id) === Number(id));
    const next = (Number(cur && cur.meters) || 1) - 1;
    if (next < 0.5) AL.cart.remove(id);
    else AL.cart.setMeters(id, next);
  }
  if (rm) AL.cart.remove(rm.dataset.cartRm);
});

document.addEventListener("change", e => {
  const inp = e.target.closest("[data-cart-meters]");
  if (inp) AL.cart.setMeters(inp.dataset.cartMeters, inp.value);
});

/* ===== درج السلة ===== */
AL.openCart = function () {
  document.querySelector(".cart-drawer")?.classList.add("open");
  document.querySelector(".cart-overlay")?.classList.add("open");
  document.body.style.overflow = "hidden";
  AL.cart.render();
};
AL.closeCart = function () {
  document.querySelector(".cart-drawer")?.classList.remove("open");
  document.querySelector(".cart-overlay")?.classList.remove("open");
  document.body.style.overflow = "";
};

/* ===== إتمام الطلب ===== */
AL.coupon = null;

/* قيمة الخصم الحالية محسوبة على إجمالي السلة */
AL.couponDiscount = function () {
  if (!AL.coupon) return 0;
  const subtotal = AL.cart.total();
  const raw = AL.coupon.kind === "amount"
    ? Number(AL.coupon.value)
    : subtotal * (Number(AL.coupon.value) / 100);
  return Math.max(0, Math.min(subtotal, Math.round(raw * 100) / 100));
};

/* رسم ملخّص الطلب مع الخصم */
AL.renderCheckoutSummary = function () {
  const ul = document.querySelector("[data-summary]");
  if (!ul) return;
  const subtotal = AL.cart.total();
  const discount = AL.couponDiscount();

  const rows = AL.cart.lines().map(l =>
    `<li><span>${AL.esc(l.product.name)} — ${l.meters} متر</span><span>${AL.money(l.lineTotal)}</span></li>`
  );
  rows.push(`<li><span>الإجمالي الفرعي</span><span>${AL.money(subtotal)}</span></li>`);
  if (discount > 0)
    rows.push(`<li class="discount"><span>خصم ${AL.esc(AL.coupon.code)}</span><span>− ${AL.money(discount)}</span></li>`);
  rows.push(`<li class="grand"><span>الإجمالي المطلوب</span><span>${AL.money(subtotal - discount)}</span></li>`);
  ul.innerHTML = rows.join("");
};

/* تطبيق كود الخصم */
AL.applyCoupon = async function () {
  const input = document.querySelector("[data-coupon-input]");
  const note = document.querySelector("[data-coupon-note]");
  const code = (input ? input.value : "").trim();
  if (!code) { if (note) note.hidden = true; return; }

  try {
    const r = await fetch("/api/coupon/check", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, subtotal: AL.cart.total() })
    });
    const res = await r.json();
    if (!r.ok) throw new Error(res.error || "كود غير صحيح");
    AL.coupon = { code: res.code, kind: res.kind, value: res.value };
    if (note) { note.hidden = false; note.textContent = `تم تطبيق كود «${res.code}» — خصم ${AL.money(res.discount)}`; }
    AL.renderCheckoutSummary();
    AL.toast("تم تطبيق كود الخصم");
  } catch (ex) {
    AL.coupon = null;
    if (note) { note.hidden = false; note.textContent = ex.message; }
    AL.renderCheckoutSummary();
  }
};

AL.openCheckout = function () {
  if (!AL.cart.count()) {
    AL.toast("السلة فاضية، ضيف قماش الأول", true);
    return;
  }
  AL.renderCheckoutSummary();
  const modal = document.querySelector(".modal");
  if (!modal) return;
  modal.classList.add("open");
  document.body.style.overflow = "hidden";
  const err = modal.querySelector("[data-form-error]");
  if (err) err.hidden = true;
};

AL.closeCheckout = function () {
  document.querySelector(".modal")?.classList.remove("open");
  document.body.style.overflow = "";
};

AL.submitOrder = async function (e) {
  e.preventDefault();
  const form = e.target;
  const modal = form.closest(".modal");
  const errBox = modal.querySelector("[data-form-error]");
  const btn = form.querySelector('button[type="submit"]');

  const data = {
    name: form.name.value.trim(),
    phone: form.phone.value.trim(),
    city: form.city.value.trim(),
    address: form.address.value.trim(),
    note: form.note.value.trim(),
    coupon: (document.querySelector("[data-coupon-input]")?.value || "").trim(),
    items: AL.cart.read().map(i => ({ id: i.id, meters: i.meters }))
  };

  const fail = msg => {
    errBox.textContent = msg;
    errBox.hidden = false;
  };

  if (!data.name) return fail("اكتب اسمك لو سمحت");
  if (AL.digits(data.phone).length < 8) return fail("اكتب رقم موبايل صحيح");
  if (!data.address) return fail("اكتب العنوان بالتفصيل");
  if (!data.items.length) return fail("السلة فاضية");

  if (errBox) errBox.hidden = true;
  btn.disabled = true;
  const original = btn.textContent;
  btn.textContent = "جاري إرسال الطلب...";

  try {
    const r = await fetch("/api/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data)
    });
    const res = await r.json();
    if (!r.ok) throw new Error(res.error || "تعذّر إرسال الطلب");

    const lines = AL.cart.lines();
    const discount = Number(res.discount) || 0;
    const msg = [
      "السلام عليكم، عايز أطلب من الوليد تكستايل",
      "",
      "رقم الطلب: " + res.code,
      "الاسم: " + data.name,
      "الموبايل: " + data.phone,
      data.city ? "المدينة: " + data.city : "",
      "العنوان: " + data.address,
      "",
      "الأقمشة المطلوبة:",
      ...lines.map((l, i) => `${i + 1}) ${l.product.name} (${l.product.code || "-"}) — ${l.meters} متر × ${l.price} = ${l.lineTotal} ج.م`),
      "",
      "الإجمالي الفرعي: " + AL.money(res.subtotal),
      discount > 0 ? `خصم (${res.coupon}): - ${AL.money(discount)}` : "",
      "الإجمالي المطلوب: " + AL.money(res.total),
      data.note ? "ملاحظات: " + data.note : ""
    ].filter(Boolean).join("\n");

    window.open(AL.waLink(msg), "_blank", "noopener");

    AL.cart.clear();
    AL.coupon = null;
    const ci = document.querySelector("[data-coupon-input]");
    if (ci) ci.value = "";
    const cn = document.querySelector("[data-coupon-note]");
    if (cn) cn.hidden = true;
    form.reset();
    AL.closeCheckout();
    AL.toast("تم تسجيل طلبك رقم " + res.code);

    setTimeout(() => {
      alert("تم تسجيل طلبك بنجاح ✅\nرقم الطلب: " + res.code +
        "\nالإجمالي المطلوب: " + AL.money(res.total) +
        "\n\nافتح الواتساب وأرسل الرسالة الجاهزة لتأكيد الطلب.");
    }, 300);
  } catch (ex) {
    fail(ex.message);
  } finally {
    btn.disabled = false;
    btn.textContent = original;
  }
};

/* ===== حقن الواجهة المشتركة (السلة + المودال + الأزرار العائمة) ===== */
AL.injectUI = function () {
  if (document.querySelector(".cart-drawer")) return;
  const wrap = document.createElement("div");
  wrap.innerHTML = `
<div class="cart-overlay" data-close-cart></div>
<aside class="cart-drawer" aria-label="سلة الأمتار">
  <div class="cart-head">
    <h3>سلة الأمتار</h3>
    <button class="cart-close" data-close-cart type="button" aria-label="إغلاق">&times;</button>
  </div>
  <div class="cart-body" data-cart-body></div>
  <div class="cart-foot" data-cart-foot hidden>
    <div class="cart-total"><span>الإجمالي</span><strong data-cart-total>0 ج.م</strong></div>
    <button class="btn btn-gold btn-block" data-checkout type="button">إتمام الطلب</button>
    <p class="hint center mt-1">هيتم تسجيل الطلب وفتح واتساب برسالة جاهزة فيها تفاصيل طلبك.</p>
  </div>
</aside>

<a class="wa-float" data-wa="السلام عليكم، عايز أستفسر عن أقمشة التنجيد" aria-label="واتساب">
  <svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm5.3 14.1c-.2.6-1.3 1.2-1.8 1.2-.5 0-2.4-.3-4.6-2.4-1.6-1.5-2.4-3.4-2.4-4.4 0-1 .5-1.5.7-1.7.2-.2.5-.3.7-.3h.5c.2 0 .4 0 .6.5l.8 1.9c.1.2.1.4 0 .6l-.3.5-.4.4c-.1.1-.3.3-.1.6.2.3.8 1.2 1.6 1.9 1 .9 1.8 1.2 2.1 1.3.3.1.4.1.6-.1l.7-.8c.2-.2.4-.2.6-.1l1.8.9c.5.2.5.4.5.6 0 .1 0 .5-.2 1Z"/></svg>
</a>
<button class="to-top" type="button" aria-label="أعلى الصفحة">
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m6 15 6-6 6 6"/></svg>
</button>

<div class="modal">
  <div class="modal-card">
    <div class="modal-head">
      <h3>إتمام الطلب</h3>
      <button class="cart-close" data-close-modal type="button" aria-label="إغلاق">&times;</button>
    </div>
    <ul class="summary-list" data-summary></ul>
    <div class="coupon-box">
      <input type="text" data-coupon-input placeholder="كود الخصم (لو عندك)" aria-label="كود الخصم" />
      <button type="button" class="btn btn-outline btn-sm" data-coupon-apply>تطبيق</button>
    </div>
    <p class="hint" data-coupon-note hidden></p>
    <div class="alert alert-error" data-form-error hidden></div>
    <form data-order-form novalidate>
      <div class="form-row">
        <div class="field">
          <label for="o-name">الاسم *</label>
          <input id="o-name" name="name" type="text" placeholder="اسمك بالكامل">
        </div>
        <div class="field">
          <label for="o-phone">الموبايل *</label>
          <input id="o-phone" name="phone" type="tel" placeholder="01xxxxxxxxx" dir="ltr">
        </div>
      </div>
      <div class="form-row">
        <div class="field">
          <label for="o-city">المدينة</label>
          <input id="o-city" name="city" type="text" placeholder="مثال: القاهرة">
        </div>
        <div class="field">
          <label for="o-address">العنوان *</label>
          <input id="o-address" name="address" type="text" placeholder="الشارع / المنطقة">
        </div>
      </div>
      <div class="field">
        <label for="o-note">ملاحظات (لون معين، تفصيل، معاد توصيل...)</label>
        <textarea id="o-note" name="note" placeholder="اكتب أي تفاصيل تحب نعرفها"></textarea>
      </div>
      <button class="btn btn-gold btn-block" type="submit">تأكيد وإرسال على واتساب</button>
      <p class="hint center mt-2">الطلب يتسجّل عندنا في المعرض وتوصلك رسالة تأكيد برقم الطلب.</p>
    </form>
  </div>
</div>`;
  while (wrap.firstChild) document.body.appendChild(wrap.firstChild);
};

/* ===== الهيدر والتفاعلات ===== */
function initHeader() {
  const header = document.querySelector(".site-header");
  const nav = document.querySelector(".nav");
  document.querySelector(".nav-toggle")?.addEventListener("click", () => nav.classList.toggle("open"));
  const onScroll = () => {
    header?.classList.toggle("scrolled", window.scrollY > 24);
    document.querySelector(".to-top")?.classList.toggle("show", window.scrollY > 600);
  };
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  document.querySelector(".to-top")?.addEventListener("click", () =>
    window.scrollTo({ top: 0, behavior: "smooth" }));

  document.querySelectorAll("[data-open-cart]").forEach(el =>
    el.addEventListener("click", e => { e.preventDefault(); AL.openCart(); }));
  document.querySelectorAll("[data-close-cart]").forEach(el =>
    el.addEventListener("click", AL.closeCart));
  document.querySelectorAll("[data-checkout]").forEach(el =>
    el.addEventListener("click", () => { AL.closeCart(); AL.openCheckout(); }));
  document.querySelectorAll("[data-close-modal]").forEach(el =>
    el.addEventListener("click", AL.closeCheckout));
  document.querySelector(".modal")?.addEventListener("click", e => {
    if (e.target.classList.contains("modal")) AL.closeCheckout();
  });
  document.querySelector("[data-order-form]")?.addEventListener("submit", AL.submitOrder);

  document.querySelectorAll("[data-coupon-apply]").forEach(el =>
    el.addEventListener("click", () => AL.applyCoupon()));
  document.querySelector("[data-coupon-input]")?.addEventListener("keydown", e => {
    if (e.key === "Enter") { e.preventDefault(); AL.applyCoupon(); }
  });

  /* تفعيل لينك الصفحة الحالية */
  const page = location.pathname.split("/").pop() || "index.html";
  document.querySelectorAll(".nav a").forEach(a => {
    if (a.getAttribute("href") === page) a.classList.add("active");
  });
}

function initReveal() {
  const els = document.querySelectorAll(".reveal");
  if (!("IntersectionObserver" in window)) {
    els.forEach(el => el.classList.add("in"));
    return;
  }
  const io = new IntersectionObserver(entries => {
    entries.forEach(en => {
      if (en.isIntersecting) {
        en.target.classList.add("in");
        io.unobserve(en.target);
      }
    });
  }, { threshold: 0.12 });
  els.forEach(el => io.observe(el));
}

/* ===== التشغيل ===== */
document.addEventListener("DOMContentLoaded", async () => {
  AL.injectUI();
  initHeader();
  initReveal();
  AL.cart.syncBadge();
  await AL.loadConfig();
  await AL.loadProducts();
  AL.cart.render();
  if (typeof AL.pageReady === "function") AL.pageReady();
});
