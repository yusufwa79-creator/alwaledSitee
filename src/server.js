"use strict";

/* =========================================================
   الوليد تكستايل — سيرفر المعرض (Express + SQLite)
   التشغيل:  npm start
   ========================================================= */

require("dotenv").config();

const path = require("node:path");
const fs = require("node:fs");
const express = require("express");
const cookieParser = require("cookie-parser");
const bcrypt = require("bcryptjs");

const { db, seed, toProduct, getSettings, saveSettings,
  toCoupon, findCoupon, couponDiscount, topProducts, soldMetersMap } = require("./db");
const { login, setCookie, clearCookie, requireAuth } = require("./auth");

seed();

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: "8mb" }));
app.use(cookieParser());

/* مجلد صور الأقمشة المرفوعة من الجهاز (يتغيّر من متغيّر البيئة عند النشر) */
const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(__dirname, "..", "public", "uploads");
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

app.use(express.static(path.join(__dirname, "..", "public")));
app.use("/uploads", express.static(UPLOAD_DIR));

/* =========================================================
   مسارات عامة (بدون تسجيل دخول)
   ========================================================= */

/* إعدادات الموقع العامة */
app.get("/api/config", (req, res) => {
  res.json(getSettings());
});

/* قائمة الأقمشة */
app.get("/api/products", (req, res) => {
  const sold = soldMetersMap();
  const rows = db.prepare("SELECT * FROM products ORDER BY id DESC").all();
  res.json(rows.map(r => ({ ...toProduct(r), soldMeters: sold[r.id] || 0 })));
});

/* الأكثر طلباً (عام) */
app.get("/api/popular", (req, res) => {
  res.json(topProducts(req.query.limit));
});

/* التحقق من كوبون خصم (عام) */
app.post("/api/coupon/check", (req, res) => {
  const { code, subtotal } = req.body || {};
  const coupon = findCoupon(code);
  if (!coupon) return res.status(404).json({ error: "كود الخصم غير صحيح أو منتهي" });
  const base = Math.max(0, Number(subtotal) || 0);
  const discount = couponDiscount(coupon, base);
  res.json({
    ok: true,
    code: coupon.code,
    kind: coupon.kind,
    value: coupon.value,
    discount,
    total: Math.round((base - discount) * 100) / 100
  });
});

/* إنشاء طلب جديد (بالأمتار) */
app.post("/api/orders", (req, res) => {
  const { name, phone, city, address, note, items, coupon } = req.body || {};
  if (!name || !phone || !address)
    return res.status(400).json({ error: "الاسم والموبايل والعنوان مطلوبين" });
  if (!Array.isArray(items) || !items.length)
    return res.status(400).json({ error: "السلة فاضية، اختار الأقمشة الأول" });

  /* الأسعار تُقرأ من قاعدة البيانات لمنع التلاعب */
  const getProduct = db.prepare("SELECT * FROM products WHERE id = ?");
  const finalItems = [];
  let total = 0;

  for (const item of items) {
    const p = getProduct.get(Number(item.id));
    if (!p) continue;
    const min = Number(p.min_meters) > 0 ? Number(p.min_meters) : 1;
    const meters = Math.max(min, Math.min(9999, Math.round((Number(item.meters) || min) * 100) / 100));
    const lineTotal = Math.round(p.price * meters * 100) / 100;
    total += lineTotal;
    finalItems.push({ product_id: p.id, name: p.name, code: p.code, price: p.price, meters });
  }
  if (!finalItems.length)
    return res.status(400).json({ error: "لا توجد أقمشة متاحة في الطلب" });

  total = Math.round(total * 100) / 100;

  /* كوبون الخصم (لو موجود وسليم) */
  const appliedCoupon = findCoupon(coupon);
  const discount = appliedCoupon ? couponDiscount(appliedCoupon, total) : 0;
  const payable = Math.round((total - discount) * 100) / 100;

  const code = "AL-" + Date.now().toString().slice(-6);
  const info = db.prepare(
    "INSERT INTO orders (code, name, phone, city, address, note, total, coupon, discount) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
  ).run(
    code,
    String(name).trim(),
    String(phone).trim(),
    String(city || "").trim(),
    String(address).trim(),
    String(note || "").trim(),
    total,
    appliedCoupon ? appliedCoupon.code : "",
    discount
  );

  const orderId = info.lastInsertRowid;
  const insertItem = db.prepare(
    "INSERT INTO order_items (order_id, product_id, name, code, price, meters) VALUES (?, ?, ?, ?, ?, ?)"
  );
  for (const it of finalItems) insertItem.run(orderId, it.product_id, it.name, it.code, it.price, it.meters);

  res.status(201).json({
    ok: true, code,
    subtotal: total,
    discount,
    coupon: appliedCoupon ? appliedCoupon.code : "",
    total: payable,
    whatsapp: getSettings().whatsapp
  });
});

/* =========================================================
   المصادقة
   ========================================================= */

app.post("/api/auth/login", (req, res) => {
  const { email, password } = req.body || {};
  const token = login(String(email || "").trim().toLowerCase(), String(password || ""));
  if (!token) return res.status(401).json({ error: "البريد أو كلمة المرور غير صحيحة" });
  setCookie(res, token);
  res.json({ ok: true });
});

app.post("/api/auth/logout", (req, res) => {
  clearCookie(res);
  res.json({ ok: true });
});

app.get("/api/auth/me", requireAuth, (req, res) => {
  res.json({ email: req.admin.email });
});

app.post("/api/auth/change-password", requireAuth, (req, res) => {
  const { password } = req.body || {};
  if (!password || String(password).length < 6)
    return res.status(400).json({ error: "كلمة المرور يجب أن تكون ٦ أحرف على الأقل" });
  db.prepare("UPDATE admins SET password_hash = ? WHERE id = ?")
    .run(bcrypt.hashSync(String(password), 10), req.admin.id);
  res.json({ ok: true });
});

/* =========================================================
   إدارة الأقمشة (أدمن)
   ========================================================= */

function productPayload(body) {
  const b = body || {};
  if (!b.name || !String(b.name).trim()) return { error: "اسم القماش مطلوب" };
  const price = Number(b.price);
  if (!(price >= 0)) return { error: "سعر المتر غير صحيح" };
  return {
    values: [
      String(b.code || "").trim(),
      String(b.name).trim(),
      String(b.type || "").trim(),
      String(b.color || "").trim(),
      Math.max(0, parseInt(b.width, 10) || 0),
      price,
      Math.max(0, Number(b.minMeters) || 0) || 1,
      Math.max(0, Number(b.stock) || 0),
      String(b.desc || "").trim(),
      String(b.img || "").trim()
    ]
  };
}

app.post("/api/products", requireAuth, (req, res) => {
  const parsed = productPayload(req.body);
  if (parsed.error) return res.status(400).json({ error: parsed.error });

  const info = db.prepare(
    "INSERT INTO products (code, name, type, color, width, price, min_meters, stock, descr, img) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
  ).run(...parsed.values);

  res.status(201).json(toProduct(db.prepare("SELECT * FROM products WHERE id = ?").get(info.lastInsertRowid)));
});

app.put("/api/products/:id", requireAuth, (req, res) => {
  const id = Number(req.params.id);
  if (!db.prepare("SELECT id FROM products WHERE id = ?").get(id))
    return res.status(404).json({ error: "القماش غير موجود" });

  const parsed = productPayload(req.body);
  if (parsed.error) return res.status(400).json({ error: parsed.error });

  db.prepare(
    "UPDATE products SET code = ?, name = ?, type = ?, color = ?, width = ?, price = ?, min_meters = ?, stock = ?, descr = ?, img = ? WHERE id = ?"
  ).run(...parsed.values, id);

  res.json(toProduct(db.prepare("SELECT * FROM products WHERE id = ?").get(id)));
});

app.delete("/api/products/:id", requireAuth, (req, res) => {
  db.prepare("DELETE FROM products WHERE id = ?").run(Number(req.params.id));
  res.json({ ok: true });
});

/* =========================================================
   رفع صور الأقمشة من الجهاز (تُحفظ في public/uploads)
   ========================================================= */
const IMG_EXT = { png: "png", jpg: "jpg", jpeg: "jpg", webp: "webp", gif: "gif" };

app.post("/api/upload", requireAuth, (req, res) => {
  const data = String((req.body && req.body.data) || "");
  const m = data.match(/^data:image\/(png|jpe?g|webp|gif);base64,([A-Za-z0-9+/=]+)$/);
  if (!m) return res.status(400).json({ error: "صورة غير صالحة — الصيغ المدعومة: JPG, PNG, WEBP, GIF" });

  const buf = Buffer.from(m[2], "base64");
  if (!buf.length) return res.status(400).json({ error: "ملف الصورة فارغ" });
  if (buf.length > 5 * 1024 * 1024) return res.status(400).json({ error: "حجم الصورة كبير — الحد الأقصى 5 ميجا" });

  const ext = IMG_EXT[m[1]] || "jpg";
  const name = `img-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  fs.writeFileSync(path.join(UPLOAD_DIR, name), buf);
  res.status(201).json({ ok: true, url: "/uploads/" + name });
});

/* =========================================================
   إدارة الطلبات (أدمن)
   ========================================================= */

const STATUSES = ["جديد", "تم التواصل", "تم التجهيز", "تم التسليم", "ملغي"];

app.get("/api/orders", requireAuth, (req, res) => {
  const { status } = req.query;
  const rows = status
    ? db.prepare("SELECT * FROM orders WHERE status = ? ORDER BY id DESC").all(String(status))
    : db.prepare("SELECT * FROM orders ORDER BY id DESC").all();

  const itemStmt = db.prepare("SELECT product_id, name, code, price, meters FROM order_items WHERE order_id = ?");
  res.json(rows.map(o => ({
    id: o.code,
    dbId: o.id,
    date: o.created_at,
    status: o.status,
    total: o.total,
    coupon: o.coupon || "",
    discount: o.discount || 0,
    customer: { name: o.name, phone: o.phone, city: o.city, address: o.address, note: o.note },
    items: itemStmt.all(o.id)
  })));
});

app.patch("/api/orders/:id", requireAuth, (req, res) => {
  const { status } = req.body || {};
  if (!STATUSES.includes(status)) return res.status(400).json({ error: "حالة غير معروفة" });
  db.prepare("UPDATE orders SET status = ? WHERE code = ?").run(status, String(req.params.id));
  res.json({ ok: true });
});

app.delete("/api/orders/:id", requireAuth, (req, res) => {
  db.prepare("DELETE FROM orders WHERE code = ?").run(String(req.params.id));
  res.json({ ok: true });
});

/* =========================================================
   الكوبونات والأكثر طلباً (أدمن)
   ========================================================= */

app.get("/api/coupons", requireAuth, (req, res) => {
  const rows = db.prepare("SELECT * FROM coupons ORDER BY id DESC").all();
  res.json(rows.map(toCoupon));
});

function couponPayload(body) {
  const b = body || {};
  const code = String(b.code || "").trim().toUpperCase().replace(/\s+/g, "");
  if (!code) return { error: "كود الخصم مطلوب" };
  const kind = b.kind === "amount" ? "amount" : "percent";
  const value = Number(b.value);
  if (!(value > 0)) return { error: "قيمة الخصم غير صحيحة" };
  if (kind === "percent" && value > 100) return { error: "نسبة الخصم لا تزيد عن 100%" };
  const active = b.active === false || b.active === 0 || b.active === "0" ? 0 : 1;
  return { values: [code, kind, value, active] };
}

app.post("/api/coupons", requireAuth, (req, res) => {
  const parsed = couponPayload(req.body);
  if (parsed.error) return res.status(400).json({ error: parsed.error });
  if (db.prepare("SELECT id FROM coupons WHERE code = ?").get(parsed.values[0]))
    return res.status(400).json({ error: "الكود مستخدم بالفعل" });
  const info = db.prepare("INSERT INTO coupons (code, kind, value, active) VALUES (?, ?, ?, ?)").run(...parsed.values);
  res.status(201).json(toCoupon(db.prepare("SELECT * FROM coupons WHERE id = ?").get(info.lastInsertRowid)));
});

app.put("/api/coupons/:id", requireAuth, (req, res) => {
  const id = Number(req.params.id);
  if (!db.prepare("SELECT id FROM coupons WHERE id = ?").get(id))
    return res.status(404).json({ error: "الكوبون غير موجود" });
  const parsed = couponPayload(req.body);
  if (parsed.error) return res.status(400).json({ error: parsed.error });
  if (db.prepare("SELECT id FROM coupons WHERE code = ? AND id <> ?").get(parsed.values[0], id))
    return res.status(400).json({ error: "الكود مستخدم بالفعل" });
  db.prepare("UPDATE coupons SET code = ?, kind = ?, value = ?, active = ? WHERE id = ?").run(...parsed.values, id);
  res.json(toCoupon(db.prepare("SELECT * FROM coupons WHERE id = ?").get(id)));
});

app.delete("/api/coupons/:id", requireAuth, (req, res) => {
  db.prepare("DELETE FROM coupons WHERE id = ?").run(Number(req.params.id));
  res.json({ ok: true });
});

app.get("/api/admin/top-products", requireAuth, (req, res) => {
  res.json(topProducts(req.query.limit));
});

/* =========================================================
   الإعدادات (أدمن)
   ========================================================= */

app.get("/api/settings", requireAuth, (req, res) => {
  res.json(getSettings());
});

app.put("/api/settings", requireAuth, (req, res) => {
  const patch = req.body || {};
  if (patch.whatsapp != null) {
    const wa = String(patch.whatsapp).replace(/\D/g, "");
    if (wa.length < 8) return res.status(400).json({ error: "رقم واتساب غير صالح" });
  }
  res.json({ ok: true, settings: saveSettings(patch) });
});

/* =========================================================
   الأخطاء
   ========================================================= */

app.use("/api", (req, res) => res.status(404).json({ error: "المسار غير موجود" }));

app.use((err, req, res, next) => {
  console.error("[error]", err.message);
  res.status(err.status || 500).json({ error: "حدث خطأ في السيرفر" });
});

app.listen(PORT, () => {
  console.log(`\n  معرض الوليد تكستايل يعمل على:  http://localhost:${PORT}`);
  console.log(`  لوحة التحكم:                    http://localhost:${PORT}/admin.html\n`);
});
