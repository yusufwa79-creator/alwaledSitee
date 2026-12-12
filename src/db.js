"use strict";

/* =========================================================
   الوليد تكستايل — قاعدة البيانات (SQLite مدمج في Node)
   ========================================================= */

const path = require("node:path");
const fs = require("node:fs");
const { DatabaseSync } = require("node:sqlite");
const bcrypt = require("bcryptjs");

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, "..", "data");
fs.mkdirSync(DATA_DIR, { recursive: true });

const db = new DatabaseSync(path.join(DATA_DIR, "alwalied.db"));
db.exec("PRAGMA foreign_keys = ON;");

/* ===== الجداول ===== */
db.exec(`
CREATE TABLE IF NOT EXISTS admins (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS products (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  code       TEXT NOT NULL DEFAULT '',
  name       TEXT NOT NULL,
  type       TEXT NOT NULL DEFAULT '',
  color      TEXT NOT NULL DEFAULT '',
  width      INTEGER NOT NULL DEFAULT 140,
  price      REAL NOT NULL DEFAULT 0,
  min_meters REAL NOT NULL DEFAULT 1,
  stock      REAL NOT NULL DEFAULT 0,
  descr      TEXT NOT NULL DEFAULT '',
  img        TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS orders (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  code       TEXT NOT NULL UNIQUE,
  name       TEXT NOT NULL,
  phone      TEXT NOT NULL,
  city       TEXT NOT NULL DEFAULT '',
  address    TEXT NOT NULL DEFAULT '',
  note       TEXT NOT NULL DEFAULT '',
  total      REAL NOT NULL DEFAULT 0,
  status     TEXT NOT NULL DEFAULT 'جديد',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS order_items (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id   INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id INTEGER,
  name       TEXT NOT NULL,
  code       TEXT NOT NULL DEFAULT '',
  price      REAL NOT NULL DEFAULT 0,
  meters     REAL NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS coupons (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  code       TEXT NOT NULL UNIQUE,
  kind       TEXT NOT NULL DEFAULT 'percent',
  value      REAL NOT NULL DEFAULT 0,
  active     INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
`);

/* ===== ترقية الجداول القديمة (إضافة أعمدة ناقصة) ===== */
function ensureColumn(table, column, definition) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all();
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}
ensureColumn("orders", "coupon", "TEXT NOT NULL DEFAULT ''");
ensureColumn("orders", "discount", "REAL NOT NULL DEFAULT 0");

/* ===== الإعدادات الافتراضية ===== */
const DEFAULT_SETTINGS = {
  store_name: "الوليد تكستايل",
  store_name_en: "ALWALIED TEXTILE",
  hashtag: "قماشة تشرفك",
  slogan: "أقمشة تنجيد بجودة تشرفك وذوق يعيش معاك",
  about:
    "الوليد تكستايل معرض متخصص في أقمشة التنجيد والانتريهات والكنب. بنختار الأقمشة بنفسنا ونستوردها من أفضل المصانع، وبنقدمها لعملائنا بسعر الجملة مع خدمة تفصيل وتوصيل ومتابعة لحد ما القطعة توصلك زي ما تحب.",
  whatsapp: "201012784036",
  phone1: "01012784036",
  phone2: "01028462738",
  facebook: "https://www.facebook.com/profile.php?id=61556182262317",
  instagram: "https://www.instagram.com/al_waled_textile",
  tiktok: "https://www.tiktok.com/@.alwaleed86",
  address: "",
  hours: "",
  map_query: "الوليد تكستايل أقمشة تنجيد"
};

const SETTING_KEYS = Object.keys(DEFAULT_SETTINGS);

/* ===== بيانات أولية (أقمشة) ===== */
const IMG = (p, size) => `https://coresg-normal.trae.ai/api/ide/v1/text_to_image?prompt=${p}&image_size=${size}`;

const DEFAULT_PRODUCTS = [
  {
    code: "FA-101", name: "شمواه ملكي بيج", type: "شمواه", color: "بيج", width: 140,
    price: 320, min: 1, stock: 120,
    desc: "شمواه ناعم بملمس حريري ومقاوم للاستخدام اليومي — مناسب للانتريهات والكنب الفخم.",
    img: IMG("close+up+soft+suede+upholstery+fabric+texture+beige+studio+lighting+product+photo", "square_hd")
  },
  {
    code: "FA-102", name: "كتان مصري طبيعي", type: "كتان", color: "كريمي", width: 150,
    price: 195, min: 1, stock: 200,
    desc: "كتان طبيعي 100% يسمح بالتهوية وشكله راقي وثابت مع الغسيل.",
    img: IMG("natural+linen+upholstery+fabric+roll+cream+texture+close+up+studio+product+photography", "square_hd")
  },
  {
    code: "FA-103", name: "مخمل إميرالد", type: "مخمل", color: "أخضر", width: 140,
    price: 420, min: 1, stock: 45,
    desc: "مخمل كثيف بلمعة هادئة ولون أخضر عميق — لمسة فخامة لأي صالون.",
    img: IMG("luxury+velvet+upholstery+fabric+emerald+green+texture+close+up+studio+lighting", "square_hd")
  },
  {
    code: "FA-104", name: "جاكار دمشقي ذهبي", type: "جاكار", color: "ذهبي", width: 140,
    price: 380, min: 1, stock: 60,
    desc: "جاكار منقوش بنقشة دمشقية وأنسجة ذهبية — للاستخدامات الكلاسيكية الفخمة.",
    img: IMG("damask+jacquard+upholstery+fabric+gold+pattern+texture+close+up+product+photo", "square_hd")
  },
  {
    code: "FA-105", name: "قطن كانفاس سادة", type: "قطن", color: "رمادي", width: 150,
    price: 210, min: 1, stock: 260,
    desc: "قطن كانفاس متين عملي وسهل التنظيف — الاختيار الاقتصادي للاستخدام اليومي.",
    img: IMG("cotton+canvas+upholstery+fabric+texture+gray+close+up+studio+product+photo", "square_hd")
  },
  {
    code: "FA-106", name: "جلد صناعي بني", type: "جلد صناعي", color: "بني", width: 140,
    price: 275, min: 1, stock: 150,
    desc: "جلد صناعي عالي الجودة مقاوم للخدش وسهل المسح — مثالي للكافيهات والمطاعم.",
    img: IMG("faux+leather+upholstery+fabric+texture+brown+close+up+product+photography+studio", "square_hd")
  },
  {
    code: "FA-107", name: "قماش مقاوم للماء", type: "مقاوم للماء", color: "أزرق", width: 140,
    price: 260, min: 1, stock: 300,
    desc: "قماش معالج ضد الماء والبقع — مناسب للأماكن المفتوحة وجلسات الحدائق.",
    img: IMG("water+repellent+outdoor+upholstery+fabric+blue+texture+close+up+studio+lighting", "square_hd")
  },
  {
    code: "FA-108", name: "مخمل رمادي فحمي", type: "مخمل", color: "رمادي", width: 140,
    price: 390, min: 1, stock: 70,
    desc: "مخمل رمادي فحمي بملمس مخملي غني — مناسب للمودرن والانتريهات الرمادية.",
    img: IMG("charcoal+gray+velvet+upholstery+fabric+texture+close+up+luxury+studio+lighting", "square_hd")
  }
];

function seed() {
  /* حساب الأدمن */
  const adminCount = db.prepare("SELECT COUNT(*) AS c FROM admins").get().c;
  if (!adminCount) {
    const email = (process.env.ADMIN_EMAIL || "admin@alwalied.com").trim().toLowerCase();
    const pass = process.env.ADMIN_PASSWORD || "alwalied1234";
    db.prepare("INSERT INTO admins (email, password_hash) VALUES (?, ?)")
      .run(email, bcrypt.hashSync(pass, 10));
    console.log(`[seed] تم إنشاء حساب لوحة التحكم: ${email}`);
  }

  /* الأقمشة الافتراضية */
  const prodCount = db.prepare("SELECT COUNT(*) AS c FROM products").get().c;
  if (!prodCount) {
    const stmt = db.prepare(
      "INSERT INTO products (code, name, type, color, width, price, min_meters, stock, descr, img) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
    );
    for (const p of DEFAULT_PRODUCTS) {
      stmt.run(p.code, p.name, p.type, p.color, p.width, p.price, p.min, p.stock, p.desc, p.img);
    }
    console.log(`[seed] تمت إضافة ${DEFAULT_PRODUCTS.length} أقمشة افتراضية`);
  }

  /* الإعدادات */
  const insert = db.prepare("INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)");
  for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) insert.run(key, value);

  /* رقم واتساب من متغيرات البيئة إن وُجد */
  if (process.env.OWNER_WHATSAPP) {
    db.prepare("INSERT INTO settings (key, value) VALUES ('whatsapp', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
      .run(String(process.env.OWNER_WHATSAPP).replace(/\D/g, ""));
  }
}

/* قراءة كل الإعدادات ككائن واحد (مع القيم الافتراضية) */
function getSettings() {
  const out = { ...DEFAULT_SETTINGS };
  for (const row of db.prepare("SELECT key, value FROM settings").all()) {
    if (SETTING_KEYS.includes(row.key)) out[row.key] = row.value;
  }
  return out;
}

/* حفظ مجموعة إعدادات */
function saveSettings(patch) {
  const stmt = db.prepare(
    "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
  );
  for (const key of SETTING_KEYS) {
    if (!(key in patch)) continue;
    let value = String(patch[key] == null ? "" : patch[key]).trim();
    if (key === "whatsapp") value = value.replace(/\D/g, "");
    stmt.run(key, value);
  }
  return getSettings();
}

/* تحويل صف القماش للشكل الذي تتوقعه الواجهة */
function toProduct(row) {
  if (!row) return null;
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    type: row.type,
    color: row.color,
    width: row.width,
    price: row.price,
    minMeters: row.min_meters,
    stock: row.stock,
    desc: row.descr,
    img: row.img
  };
}

/* ===== الكوبونات ===== */
function toCoupon(row) {
  if (!row) return null;
  return {
    id: row.id,
    code: row.code,
    kind: row.kind === "amount" ? "amount" : "percent",
    value: row.value,
    active: !!row.active,
    created_at: row.created_at
  };
}

/* إيجاد كوبون فعّال بالكود */
function findCoupon(code) {
  const c = String(code || "").trim().toUpperCase();
  if (!c) return null;
  const row = db.prepare("SELECT * FROM coupons WHERE code = ?").get(c);
  return row && row.active ? toCoupon(row) : null;
}

/* حساب قيمة الخصم من كوبون على مبلغ */
function couponDiscount(coupon, subtotal) {
  if (!coupon || !coupon.active) return 0;
  const base = Math.max(0, Number(subtotal) || 0);
  let d = coupon.kind === "amount" ? Number(coupon.value) : base * (Number(coupon.value) / 100);
  return Math.max(0, Math.min(base, Math.round(d * 100) / 100));
}

/* الأكثر طلباً (إجمالي الأمتار المباعة لكل قماش) */
function topProducts(limit) {
  const n = Math.min(50, Math.max(1, Number(limit) || 8));
  return db.prepare(`
    SELECT p.id, p.code, p.name, p.type, p.price,
           COALESCE(SUM(oi.meters), 0) AS sold_meters,
           COALESCE(SUM(oi.price * oi.meters), 0) AS sold_total,
           COUNT(oi.id) AS sold_count
    FROM products p
    JOIN order_items oi ON oi.product_id = p.id
    GROUP BY p.id
    ORDER BY sold_meters DESC, sold_count DESC
    LIMIT ?
  `).all(n);
}

/* خريطة: عدد الأمتار المباعة لكل قماش */
function soldMetersMap() {
  const rows = db.prepare(
    "SELECT product_id, COALESCE(SUM(meters), 0) AS m FROM order_items WHERE product_id IS NOT NULL GROUP BY product_id"
  ).all();
  const map = {};
  for (const r of rows) map[r.product_id] = r.m;
  return map;
}

module.exports = { db, seed, toProduct, getSettings, saveSettings, SETTING_KEYS, DEFAULT_SETTINGS,
  toCoupon, findCoupon, couponDiscount, topProducts, soldMetersMap };
