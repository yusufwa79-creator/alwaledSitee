"use strict";

/* =========================================================
   الوليد تكستايل — المصادقة (JWT داخل كوكي httpOnly)
   ========================================================= */

const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
const { db } = require("./db");

const SECRET = process.env.JWT_SECRET || "alwalied-dev-secret-change-me";
const COOKIE = "alwalied_token";
const WEEK = 1000 * 60 * 60 * 24 * 7;

/* التحقق من بيانات الدخول وإصدار التوكن */
function login(email, password) {
  const admin = db.prepare("SELECT * FROM admins WHERE email = ?").get(email);
  if (!admin) return null;
  if (!bcrypt.compareSync(password, admin.password_hash)) return null;
  return jwt.sign({ id: admin.id, email: admin.email }, SECRET, { expiresIn: "7d" });
}

/* تثبيت الكوكي */
function setCookie(res, token) {
  res.cookie(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: WEEK
  });
}

function clearCookie(res) {
  res.clearCookie(COOKIE);
}

/* حارس المسارات المحمية */
function requireAuth(req, res, next) {
  const token = req.cookies && req.cookies[COOKIE];
  if (!token) return res.status(401).json({ error: "غير مصرّح بالدخول" });
  try {
    req.admin = jwt.verify(token, SECRET);
    next();
  } catch {
    clearCookie(res);
    return res.status(401).json({ error: "انتهت الجلسة، سجّل الدخول مرة أخرى" });
  }
}

module.exports = { login, setCookie, clearCookie, requireAuth, COOKIE };
