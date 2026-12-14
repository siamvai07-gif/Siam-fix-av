// server.ts
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { createServer as createViteServer } from "vite";

// shared/rbac.ts
import crypto from "crypto";
var DATABASE_URL = "https://nagad-17cbb-default-rtdb.firebaseio.com";
var DEFAULT_MASTER_SALT = "rx-pay-pro-master-v1";
var DEFAULT_MASTER_HASH = "85dc5e76ae4d08a0cb116a03d03421232f411f12e95a8db9a8726536042a9c75";
var ALL_PERMISSION_KEYS = [
  "page_dashboard",
  "page_gateway_settings",
  "page_simulator",
  "page_docs",
  "view_stats",
  "view_users",
  "create_user",
  "edit_balance",
  "block_user",
  "delete_user",
  "view_deposits",
  "approve_deposits",
  "reject_deposits",
  "view_withdrawals",
  "approve_withdrawals",
  "reject_withdrawals",
  "view_tx_history",
  "view_messages",
  "edit_gateway_numbers",
  "edit_gateway_urls",
  "create_test_tx"
];
var FULL_PERMISSIONS = ALL_PERMISSION_KEYS.reduce((acc, k) => {
  acc[k] = true;
  return acc;
}, {});
var DEFAULT_ADMIN_PERMISSIONS = {
  page_dashboard: true,
  page_gateway_settings: false,
  page_simulator: false,
  page_docs: false,
  view_stats: true,
  view_users: true,
  create_user: false,
  edit_balance: false,
  block_user: false,
  delete_user: false,
  view_deposits: true,
  approve_deposits: true,
  reject_deposits: true,
  view_withdrawals: true,
  approve_withdrawals: false,
  reject_withdrawals: false,
  view_tx_history: true,
  view_messages: true,
  edit_gateway_numbers: false,
  edit_gateway_urls: false,
  create_test_tx: false
};
function sanitizePermissions(raw) {
  const out = { ...DEFAULT_ADMIN_PERMISSIONS };
  if (!raw || typeof raw !== "object") return out;
  for (const key of ALL_PERMISSION_KEYS) {
    if (key in raw) {
      out[key] = raw[key] === true;
    } else {
      out[key] = false;
    }
  }
  return out;
}
function sanitizeAllowedGateways(raw) {
  if (!raw || typeof raw !== "object") return { bkash: true, nagad: true };
  return {
    bkash: raw.bkash !== false,
    nagad: raw.nagad !== false
  };
}
function sha256(input) {
  return crypto.createHash("sha256").update(input).digest("hex");
}
function verifyMasterKey(inputKey) {
  if (typeof inputKey !== "string" || !inputKey) return false;
  const trimmed = inputKey.trim();
  const envKey = process.env.ADMIN_KEY;
  if (envKey && envKey.trim().length > 0) {
    const a = Buffer.from(sha256(trimmed), "hex");
    const b = Buffer.from(sha256(envKey.trim()), "hex");
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }
  const computed = crypto.scryptSync(trimmed, DEFAULT_MASTER_SALT, 32);
  const expected = Buffer.from(DEFAULT_MASTER_HASH, "hex");
  return computed.length === expected.length && crypto.timingSafeEqual(computed, expected);
}
function hashAdminKey(plainKey) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(plainKey.trim(), salt, 32).toString("hex");
  return `${salt}:${hash}`;
}
function verifyAdminKey(plainKey, storedHash) {
  if (!plainKey || !storedHash || !storedHash.includes(":")) return false;
  const [salt, expectedHex] = storedHash.split(":");
  if (!salt || !expectedHex) return false;
  try {
    const computed = crypto.scryptSync(plainKey.trim(), salt, 32);
    const expected = Buffer.from(expectedHex, "hex");
    return computed.length === expected.length && crypto.timingSafeEqual(computed, expected);
  } catch {
    return false;
  }
}
function generateUniqueAdminKey() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const seg = (len) => {
    const bytes = crypto.randomBytes(len);
    let s = "";
    for (let i = 0; i < len; i++) {
      s += alphabet[bytes[i] % alphabet.length];
    }
    return s;
  };
  return `RXA-${seg(4)}-${seg(4)}-${seg(4)}`;
}
function maskKeyHint(plainKey) {
  const k = plainKey.trim();
  if (k.length <= 8) return "\u2022\u2022\u2022\u2022" + k.slice(-2);
  return `${k.slice(0, 4)}-\u2022\u2022\u2022\u2022-${k.slice(-4)}`;
}
function normBD(raw) {
  const s = String(raw == null ? "" : raw).replace(/[\s\-()]/g, "");
  const n = /^(\+?880)/.test(s) ? "0" + s.replace(/^\+?880/, "") : s;
  return /^01[3-9]\d{8}$/.test(n) ? n : null;
}
function sanitizeNumber(n) {
  if (!n) return null;
  const num = normBD(n.number);
  if (!num) return null;
  return {
    id: String(n.id || "n" + Date.now() + Math.floor(Math.random() * 1e3)).replace(/[^A-Za-z0-9_-]/g, ""),
    label: String(n.label || "").slice(0, 40),
    number: num,
    active: n.active !== false
  };
}
var isHttpUrl = (u) => typeof u === "string" && /^https?:\/\//i.test(u.trim());
function sanitizeSettings(s) {
  if (!s || typeof s !== "object") return null;
  const out = {};
  out.status = s.status !== false;
  out.demo_balance = Math.max(0, Math.round(Number(s.demo_balance) || 0));
  out.player_logos = Array.isArray(s.player_logos) ? s.player_logos.filter(isHttpUrl).slice(0, 50) : [];
  out.plane_logos = Array.isArray(s.plane_logos) ? s.plane_logos.filter(isHttpUrl).slice(0, 50) : [];
  out.design = typeof s.design === "string" ? s.design.slice(0, 30) : "";
  out.aviator_url = isHttpUrl(s.aviator_url) ? s.aviator_url.trim() : "https://meek-blini-39d40d.netlify.app/";
  const APP_BASE = process.env.APP_URL || "https://ais-pre-n3jhxqdebubcsw2xdhssvs-51941593759.asia-east1.run.app";
  const gw = {};
  for (const m of ["bkash", "nagad"]) {
    const g = s.gateways && s.gateways[m] || {};
    const def = m === "bkash" ? `${APP_BASE}/bkash` : `${APP_BASE}/nagad`;
    const numbers = Array.isArray(g.numbers) ? g.numbers.map(sanitizeNumber).filter(Boolean).slice(0, 5) : [];
    gw[m] = {
      enabled: g.enabled !== false,
      url: isHttpUrl(g.url) ? g.url.trim() : def,
      logo_url: isHttpUrl(g.logo_url) ? g.logo_url.trim() : "",
      instructions: typeof g.instructions === "string" ? g.instructions.slice(0, 2e3) : "",
      pick_mode: ["random", "round_robin", "fixed"].includes(g.pick_mode) ? g.pick_mode : "random",
      active_number: typeof g.active_number === "string" ? g.active_number.slice(0, 64) : "",
      numbers
    };
  }
  out.gateways = gw;
  out.bkash_url = gw.bkash.url;
  out.nagad_url = gw.nagad.url;
  out.updatedAt = Date.now();
  return out;
}
var safeSegment = (seg) => encodeURIComponent(seg.replace(/[.#$[\]]/g, "_"));
var rtdbUrl = (p) => {
  const clean = p.split("/").filter(Boolean).map(safeSegment).join("/");
  return `${DATABASE_URL}/${clean}.json`;
};
var rtdbGet = async (p) => {
  try {
    const r = await fetch(rtdbUrl(p), { cache: "no-store" });
    if (!r.ok) return null;
    return await r.json();
  } catch (e) {
    console.warn("RTDB GET error:", p, e);
    return null;
  }
};
var rtdbPut = async (p, body) => {
  return await fetch(rtdbUrl(p), {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
};
var rtdbPatch = async (p, body) => {
  return await fetch(rtdbUrl(p), {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
};
var rtdbDelete = async (p) => {
  return await fetch(rtdbUrl(p), { method: "DELETE" });
};
async function writeActivityLog(entry) {
  try {
    const ts = Date.now();
    const id = `log_${ts}_${crypto.randomBytes(3).toString("hex")}`;
    await rtdbPut(`admin_logs/${id}`, {
      id,
      actorId: entry.actorId,
      actorName: entry.actorName,
      actorRole: entry.actorRole,
      action: entry.action,
      target: String(entry.target || "").slice(0, 120),
      details: String(entry.details || "").slice(0, 300),
      status: entry.status,
      timestamp: ts
    });
  } catch (e) {
    console.warn("Activity log write failed:", e);
  }
}
async function revokeSessionsForAdmin(adminId) {
  try {
    const all = await rtdbGet("admin_sessions") || {};
    const ops = [];
    for (const [tokenHash, sess] of Object.entries(all)) {
      if (sess && typeof sess === "object" && sess.adminId === adminId) {
        ops.push(rtdbDelete(`admin_sessions/${tokenHash}`));
      }
    }
    await Promise.all(ops);
  } catch (e) {
    console.warn("Session revocation warning:", e);
  }
}
async function mirrorGatewaySettings(gw) {
  try {
    if (gw?.bkash) {
      await rtdbPatch("settings/bkash", {
        walletNumber: gw.bkash.active_number || gw.bkash.numbers?.[0]?.number || "01854529933",
        instruction: gw.bkash.instructions || "",
        logoUrl: gw.bkash.logo_url || "",
        numbers: gw.bkash.numbers || []
      });
    }
    if (gw?.nagad) {
      await rtdbPatch("settings/nagad", {
        walletNumber: gw.nagad.active_number || gw.nagad.numbers?.[0]?.number || "01700000000",
        instruction: gw.nagad.instructions || "",
        logoUrl: gw.nagad.logo_url || "",
        numbers: gw.nagad.numbers || []
      });
    }
  } catch (e) {
    console.warn("Mirror gateway settings failed:", e);
  }
}
var ok = (data = {}) => ({
  status: 200,
  body: { ok: true, ...data }
});
var fail = (status, error) => ({
  status,
  body: { ok: false, error }
});
async function resolveSession(bearerToken) {
  if (!bearerToken) {
    return { valid: false, statusCode: 401, error: "Authentication token required" };
  }
  const tokenHash = sha256(bearerToken);
  const sess = await rtdbGet(`admin_sessions/${tokenHash}`);
  if (!sess || typeof sess !== "object") {
    return { valid: false, statusCode: 401, error: "Session expired or invalid" };
  }
  if (sess.expiresAt && Date.now() > Number(sess.expiresAt)) {
    await rtdbDelete(`admin_sessions/${tokenHash}`).catch(() => {
    });
    return { valid: false, statusCode: 401, error: "Session expired, please login again" };
  }
  if (sess.role === "master") {
    return {
      valid: true,
      tokenHash,
      session: {
        role: "master",
        adminId: "MASTER",
        adminName: "Super Master Admin",
        permissions: { ...FULL_PERMISSIONS },
        allowedGateways: { bkash: true, nagad: true }
      }
    };
  }
  const adminRec = await rtdbGet(`admins/${sess.adminId}`);
  if (!adminRec || typeof adminRec !== "object") {
    await rtdbDelete(`admin_sessions/${tokenHash}`).catch(() => {
    });
    return { valid: false, statusCode: 401, error: "Admin account no longer exists" };
  }
  if (adminRec.status === "blocked") {
    await rtdbDelete(`admin_sessions/${tokenHash}`).catch(() => {
    });
    return { valid: false, statusCode: 403, error: "\u0986\u09AA\u09A8\u09BE\u09B0 \u0985\u09CD\u09AF\u09BE\u09A1\u09AE\u09BF\u09A8 \u0985\u09CD\u09AF\u09BE\u0995\u09BE\u0989\u09A8\u09CD\u099F\u099F\u09BF \u09AC\u09CD\u09B2\u0995 \u0995\u09B0\u09BE \u09B9\u09AF\u09BC\u09C7\u099B\u09C7" };
  }
  return {
    valid: true,
    tokenHash,
    session: {
      role: "admin",
      adminId: adminRec.id || sess.adminId,
      adminName: adminRec.name || "Admin",
      permissions: sanitizePermissions(adminRec.permissions),
      allowedGateways: sanitizeAllowedGateways(adminRec.allowedGateways)
    }
  };
}
async function executeAdminAction(body, authHeader) {
  const b = body && typeof body === "object" ? body : {};
  const action = String(b.action || "").trim();
  if (!action) {
    return fail(400, "Action is required");
  }
  if (action === "auth.login") {
    const inputKey = String(b.key || "").trim();
    const routeMode = b.routeMode === "pro" ? "pro" : "admin";
    if (!inputKey) {
      return fail(400, "Login key is required");
    }
    if (verifyMasterKey(inputKey)) {
      const token2 = crypto.randomBytes(32).toString("hex");
      const tokenHash2 = sha256(token2);
      const now2 = Date.now();
      await rtdbPut(`admin_sessions/${tokenHash2}`, {
        tokenHash: tokenHash2,
        role: "master",
        adminId: "MASTER",
        adminName: "Super Master Admin",
        createdAt: now2,
        expiresAt: now2 + 12 * 60 * 60 * 1e3
      });
      await writeActivityLog({
        actorId: "MASTER",
        actorName: "Super Master Admin",
        actorRole: "master",
        action: "auth.login",
        target: routeMode === "pro" ? "/Pro" : "/",
        details: `Master Admin logged in via ${routeMode === "pro" ? "/Pro" : "/"}`,
        status: "success"
      });
      return ok({
        token: token2,
        session: {
          role: "master",
          adminId: "MASTER",
          adminName: "Super Master Admin",
          permissions: { ...FULL_PERMISSIONS },
          allowedGateways: { bkash: true, nagad: true }
        }
      });
    }
    if (routeMode === "pro") {
      await writeActivityLog({
        actorId: "UNKNOWN",
        actorName: "Unauthorized Attempt",
        actorRole: "anonymous",
        action: "auth.login",
        target: "/Pro",
        details: "Rejected non-master key attempt on /Pro route",
        status: "denied"
      });
      return fail(403, "\u09B6\u09C1\u09A7\u09C1\u09AE\u09BE\u09A4\u09CD\u09B0 Super Master Admin \u0995\u09C0 \u09A6\u09BF\u09AF\u09BC\u09C7 /Pro-\u09A4\u09C7 \u09AA\u09CD\u09B0\u09AC\u09C7\u09B6 \u0995\u09B0\u09BE \u09AF\u09BE\u09AC\u09C7");
    }
    const adminsVal = await rtdbGet("admins") || {};
    let matchedAdmin = null;
    for (const [id, rec] of Object.entries(adminsVal)) {
      const adm = rec;
      if (adm && typeof adm === "object" && adm.keyHash && verifyAdminKey(inputKey, adm.keyHash)) {
        matchedAdmin = { ...adm, id: adm.id || id };
        break;
      }
    }
    if (!matchedAdmin) {
      await writeActivityLog({
        actorId: "UNKNOWN",
        actorName: "Invalid Key",
        actorRole: "anonymous",
        action: "auth.login",
        target: "/",
        details: "Failed login attempt with invalid key",
        status: "failed"
      });
      return fail(401, "\u09AD\u09C1\u09B2 Admin Key");
    }
    if (matchedAdmin.status === "blocked") {
      await writeActivityLog({
        actorId: matchedAdmin.id,
        actorName: matchedAdmin.name,
        actorRole: "admin",
        action: "auth.login",
        target: matchedAdmin.id,
        details: "Blocked admin attempted login",
        status: "denied"
      });
      return fail(403, "\u098F\u0987 \u0985\u09CD\u09AF\u09BE\u09A1\u09AE\u09BF\u09A8 \u0985\u09CD\u09AF\u09BE\u0995\u09BE\u0989\u09A8\u09CD\u099F\u099F\u09BF Master Admin \u09A6\u09CD\u09AC\u09BE\u09B0\u09BE \u09AC\u09CD\u09B2\u0995 \u0995\u09B0\u09BE \u09B9\u09AF\u09BC\u09C7\u099B\u09C7");
    }
    const token = crypto.randomBytes(32).toString("hex");
    const tokenHash = sha256(token);
    const now = Date.now();
    await rtdbPut(`admin_sessions/${tokenHash}`, {
      tokenHash,
      role: "admin",
      adminId: matchedAdmin.id,
      adminName: matchedAdmin.name,
      createdAt: now,
      expiresAt: now + 12 * 60 * 60 * 1e3
    });
    await rtdbPatch(`admins/${matchedAdmin.id}`, { lastLoginAt: now });
    await writeActivityLog({
      actorId: matchedAdmin.id,
      actorName: matchedAdmin.name,
      actorRole: "admin",
      action: "auth.login",
      target: "/",
      details: "Sub-admin logged in",
      status: "success"
    });
    return ok({
      token,
      session: {
        role: "admin",
        adminId: matchedAdmin.id,
        adminName: matchedAdmin.name,
        permissions: sanitizePermissions(matchedAdmin.permissions),
        allowedGateways: sanitizeAllowedGateways(matchedAdmin.allowedGateways)
      }
    });
  }
  let bearer = "";
  if (authHeader && authHeader.toLowerCase().startsWith("bearer ")) {
    bearer = authHeader.slice(7).trim();
  }
  const resolved = await resolveSession(bearer);
  if (!resolved.valid || !resolved.session) {
    return fail(resolved.statusCode || 401, resolved.error || "Unauthorized");
  }
  const session = resolved.session;
  const isMaster = session.role === "master";
  const hasPerm = (p) => isMaster || session.permissions[p] === true;
  if (action === "auth.session") {
    return ok({ session });
  }
  if (action === "auth.logout") {
    if (resolved.tokenHash) {
      await rtdbDelete(`admin_sessions/${resolved.tokenHash}`);
    }
    await writeActivityLog({
      actorId: session.adminId,
      actorName: session.adminName,
      actorRole: session.role,
      action: "auth.logout",
      target: session.adminId,
      details: "Signed out",
      status: "success"
    });
    return ok({ loggedOut: true });
  }
  if (action === "ping") {
    return ok({ project: "nagad-17cbb", time: Date.now(), role: session.role });
  }
  const deny = async (target, reason) => {
    await writeActivityLog({
      actorId: session.adminId,
      actorName: session.adminName,
      actorRole: session.role,
      action,
      target,
      details: `Permission denied: ${reason}`,
      status: "denied"
    });
    return fail(403, `\u0985\u09A8\u09C1\u09AE\u09A4\u09BF \u09A8\u09C7\u0987: ${reason}`);
  };
  if (action === "admins.list") {
    if (!isMaster) return deny("admins", "Master Admin access required");
    const val = await rtdbGet("admins") || {};
    const admins = Object.entries(val).map(([id, rec]) => {
      const a = rec;
      if (!a || typeof a !== "object") return null;
      return {
        id: a.id || id,
        name: a.name || "Unnamed Admin",
        role: "admin",
        status: a.status === "blocked" ? "blocked" : "active",
        keyHint: a.keyHint || "RXA-\u2022\u2022\u2022\u2022",
        permissions: sanitizePermissions(a.permissions),
        allowedGateways: sanitizeAllowedGateways(a.allowedGateways),
        notes: a.notes || "",
        createdAt: a.createdAt || 0,
        updatedAt: a.updatedAt || 0,
        lastLoginAt: a.lastLoginAt || null,
        createdBy: a.createdBy || "MASTER"
      };
    }).filter(Boolean).sort((a, b2) => (b2.createdAt || 0) - (a.createdAt || 0));
    return ok({ admins });
  }
  if (action === "admins.create") {
    if (!isMaster) return deny("admins.create", "Master Admin access required");
    const name = String(b.name || "").trim().slice(0, 60);
    if (name.length < 2) return fail(400, "\u0985\u09CD\u09AF\u09BE\u09A1\u09AE\u09BF\u09A8\u09C7\u09B0 \u09A8\u09BE\u09AE \u0995\u09AE\u09AA\u0995\u09CD\u09B7\u09C7 \u09E8 \u0985\u0995\u09CD\u09B7\u09B0\u09C7\u09B0 \u09B9\u09A4\u09C7 \u09B9\u09AC\u09C7");
    const now = Date.now();
    const id = `adm_${now}_${crypto.randomBytes(2).toString("hex")}`;
    const plainKey = generateUniqueAdminKey();
    const keyHash = hashAdminKey(plainKey);
    const keyHint = maskKeyHint(plainKey);
    const permissions = sanitizePermissions(b.permissions);
    const allowedGateways = sanitizeAllowedGateways(b.allowedGateways);
    const notes = String(b.notes || "").trim().slice(0, 200);
    const record = {
      id,
      name,
      role: "admin",
      status: "active",
      keyHash,
      keyHint,
      permissions,
      allowedGateways,
      notes,
      createdAt: now,
      updatedAt: now,
      lastLoginAt: null,
      createdBy: "MASTER"
    };
    await rtdbPut(`admins/${id}`, record);
    await writeActivityLog({
      actorId: session.adminId,
      actorName: session.adminName,
      actorRole: "master",
      action: "admins.create",
      target: `${name} (${id})`,
      details: `Created admin account with key ${keyHint}`,
      status: "success"
    });
    const { keyHash: _omit, ...safeRecord } = record;
    return ok({ admin: safeRecord, plainKey });
  }
  if (action === "admins.update") {
    if (!isMaster) return deny(String(b.adminId || ""), "Master Admin access required");
    const adminId = String(b.adminId || "").trim();
    if (!/^[A-Za-z0-9_-]{3,40}$/.test(adminId)) return fail(400, "Invalid adminId");
    const existing = await rtdbGet(`admins/${adminId}`);
    if (!existing) return fail(404, "Admin account not found");
    const name = b.name !== void 0 ? String(b.name).trim().slice(0, 60) : existing.name;
    if (!name || name.length < 2) return fail(400, "Invalid admin name");
    const permissions = b.permissions ? sanitizePermissions(b.permissions) : sanitizePermissions(existing.permissions);
    const allowedGateways = b.allowedGateways ? sanitizeAllowedGateways(b.allowedGateways) : sanitizeAllowedGateways(existing.allowedGateways);
    const notes = b.notes !== void 0 ? String(b.notes).trim().slice(0, 200) : existing.notes || "";
    const patch = {
      name,
      permissions,
      allowedGateways,
      notes,
      updatedAt: Date.now()
    };
    await rtdbPatch(`admins/${adminId}`, patch);
    await writeActivityLog({
      actorId: session.adminId,
      actorName: session.adminName,
      actorRole: "master",
      action: "admins.update",
      target: `${name} (${adminId})`,
      details: `Updated permissions and profile`,
      status: "success"
    });
    return ok({ adminId, ...patch });
  }
  if (action === "admins.toggleBlock") {
    if (!isMaster) return deny(String(b.adminId || ""), "Master Admin access required");
    const adminId = String(b.adminId || "").trim();
    if (!/^[A-Za-z0-9_-]{3,40}$/.test(adminId)) return fail(400, "Invalid adminId");
    const existing = await rtdbGet(`admins/${adminId}`);
    if (!existing) return fail(404, "Admin account not found");
    const nextStatus = existing.status === "blocked" ? "active" : "blocked";
    await rtdbPatch(`admins/${adminId}`, { status: nextStatus, updatedAt: Date.now() });
    if (nextStatus === "blocked") {
      await revokeSessionsForAdmin(adminId);
    }
    await writeActivityLog({
      actorId: session.adminId,
      actorName: session.adminName,
      actorRole: "master",
      action: nextStatus === "blocked" ? "admins.block" : "admins.unblock",
      target: `${existing.name || adminId} (${adminId})`,
      details: `Status changed to ${nextStatus}`,
      status: "success"
    });
    return ok({ adminId, status: nextStatus });
  }
  if (action === "admins.regenerateKey") {
    if (!isMaster) return deny(String(b.adminId || ""), "Master Admin access required");
    const adminId = String(b.adminId || "").trim();
    if (!/^[A-Za-z0-9_-]{3,40}$/.test(adminId)) return fail(400, "Invalid adminId");
    const existing = await rtdbGet(`admins/${adminId}`);
    if (!existing) return fail(404, "Admin account not found");
    const plainKey = generateUniqueAdminKey();
    const keyHash = hashAdminKey(plainKey);
    const keyHint = maskKeyHint(plainKey);
    await rtdbPatch(`admins/${adminId}`, { keyHash, keyHint, updatedAt: Date.now() });
    await revokeSessionsForAdmin(adminId);
    await writeActivityLog({
      actorId: session.adminId,
      actorName: session.adminName,
      actorRole: "master",
      action: "admins.regenerateKey",
      target: `${existing.name || adminId} (${adminId})`,
      details: `Regenerated login key (${keyHint}) and revoked old sessions`,
      status: "success"
    });
    return ok({ adminId, keyHint, plainKey });
  }
  if (action === "admins.delete") {
    if (!isMaster) return deny(String(b.adminId || ""), "Master Admin access required");
    const adminId = String(b.adminId || "").trim();
    if (!/^[A-Za-z0-9_-]{3,40}$/.test(adminId)) return fail(400, "Invalid adminId");
    const existing = await rtdbGet(`admins/${adminId}`);
    await revokeSessionsForAdmin(adminId);
    await rtdbDelete(`admins/${adminId}`);
    await writeActivityLog({
      actorId: session.adminId,
      actorName: session.adminName,
      actorRole: "master",
      action: "admins.delete",
      target: `${existing?.name || adminId} (${adminId})`,
      details: "Permanently removed admin account",
      status: "success"
    });
    return ok({ deleted: adminId });
  }
  if (action === "logs.list") {
    if (!isMaster) return deny("admin_logs", "Master Admin access required");
    const val = await rtdbGet("admin_logs") || {};
    const logs = Object.values(val).filter((l) => l && typeof l === "object").sort((a, b2) => (b2.timestamp || 0) - (a.timestamp || 0)).slice(0, 300);
    return ok({ logs });
  }
  if (action === "settings.saveGlobal" || action === "settings.save") {
    if (!isMaster) return deny("settings/global", "Only Master Admin can edit global settings");
    const clean = sanitizeSettings(b.settings);
    if (!clean) return fail(400, "Invalid settings payload");
    await rtdbPatch("settings/global", clean);
    await mirrorGatewaySettings(clean.gateways);
    await writeActivityLog({
      actorId: session.adminId,
      actorName: session.adminName,
      actorRole: "master",
      action: "settings.saveGlobal",
      target: "settings/global",
      details: `Updated global settings & gateways (status=${clean.status ? "on" : "off"})`,
      status: "success"
    });
    return ok({ saved: true, updatedAt: clean.updatedAt });
  }
  if (action === "settings.saveGateways") {
    if (!hasPerm("page_gateway_settings") || !hasPerm("edit_gateway_numbers") && !hasPerm("edit_gateway_urls")) {
      return deny("settings/gateways", "Gateway settings permission required");
    }
    const currentGlobal = await rtdbGet("settings/global") || {};
    const currentGateways = currentGlobal.gateways || { bkash: {}, nagad: {} };
    const incoming = b.gateways || {};
    const APP_BASE = process.env.APP_URL || "https://ais-pre-n3jhxqdebubcsw2xdhssvs-51941593759.asia-east1.run.app";
    const updatedGateways = { ...currentGateways };
    for (const m of ["bkash", "nagad"]) {
      if (!isMaster && !session.allowedGateways[m]) continue;
      const gIn = incoming[m] || {};
      const gCur = currentGateways[m] || {};
      const nextGw = { ...gCur };
      if (hasPerm("edit_gateway_urls")) {
        const def = m === "bkash" ? `${APP_BASE}/bkash` : `${APP_BASE}/nagad`;
        nextGw.enabled = gIn.enabled !== false;
        nextGw.url = isHttpUrl(gIn.url) ? gIn.url.trim() : gCur.url || def;
        nextGw.logo_url = isHttpUrl(gIn.logo_url) ? gIn.logo_url.trim() : gIn.logo_url === "" ? "" : gCur.logo_url || "";
        nextGw.instructions = typeof gIn.instructions === "string" ? gIn.instructions.slice(0, 2e3) : gCur.instructions || "";
      }
      if (hasPerm("edit_gateway_numbers")) {
        nextGw.pick_mode = ["random", "round_robin", "fixed"].includes(gIn.pick_mode) ? gIn.pick_mode : gCur.pick_mode || "random";
        nextGw.active_number = typeof gIn.active_number === "string" ? gIn.active_number.slice(0, 64) : gCur.active_number || "";
        nextGw.numbers = Array.isArray(gIn.numbers) ? gIn.numbers.map(sanitizeNumber).filter(Boolean).slice(0, 5) : gCur.numbers || [];
      }
      updatedGateways[m] = nextGw;
    }
    const patch = {
      gateways: updatedGateways,
      bkash_url: updatedGateways.bkash?.url || currentGlobal.bkash_url || "",
      nagad_url: updatedGateways.nagad?.url || currentGlobal.nagad_url || "",
      updatedAt: Date.now()
    };
    await rtdbPatch("settings/global", patch);
    await mirrorGatewaySettings(updatedGateways);
    await writeActivityLog({
      actorId: session.adminId,
      actorName: session.adminName,
      actorRole: session.role,
      action: "settings.saveGateways",
      target: "settings/global/gateways",
      details: "Updated permitted gateway configurations",
      status: "success"
    });
    return ok({ saved: true, updatedAt: patch.updatedAt });
  }
  if (action === "users.create") {
    if (!hasPerm("create_user")) return deny(String(b.pid || ""), "Create user permission required");
    const pid = String(b.pid || "").trim();
    const bal = Math.max(0, Math.round(Number(b.balance) || 0));
    if (!/^[A-Za-z0-9_-]{3,32}$/.test(pid)) return fail(400, "Invalid Player ID (3-32 alphanumeric chars)");
    const existing = await rtdbGet(`users/${pid}`);
    if (existing) return fail(409, "\u098F\u0987 Player ID \u0986\u0997\u09C7\u0987 \u0986\u099B\u09C7");
    const now = Date.now();
    await rtdbPut(`users/${pid}`, {
      pid,
      balance: bal,
      total_deposit: bal,
      createdAt: now,
      lastSeen: now,
      lastAdjusted: now,
      status: "active",
      blockedReason: ""
    });
    await writeActivityLog({
      actorId: session.adminId,
      actorName: session.adminName,
      actorRole: session.role,
      action: "users.create",
      target: pid,
      details: `Created user ${pid} with balance \u09F3${bal}`,
      status: "success"
    });
    return ok({ pid, balance: bal });
  }
  if (action === "users.adjustBalance") {
    if (!hasPerm("edit_balance")) return deny(String(b.pid || ""), "Edit balance permission required");
    const pid = String(b.pid || "").trim();
    const delta = Number(b.delta);
    if (!/^[A-Za-z0-9_-]{3,32}$/.test(pid)) return fail(400, "Invalid Player ID");
    if (!isFinite(delta) || delta === 0) return fail(400, "\u09B8\u09A0\u09BF\u0995 \u09AA\u09B0\u09BF\u09AE\u09BE\u09A3 \u09A6\u09BF\u09A8");
    const cur = await rtdbGet(`users/${pid}`) || null;
    const curBal = cur ? Number(cur.balance) || 0 : 0;
    const newBal = Math.max(0, Math.round((curBal + delta) * 100) / 100);
    const curDep = cur ? Number(cur.total_deposit) || 0 : 0;
    const newDep = Math.max(0, curDep + (delta > 0 ? delta : 0));
    const now = Date.now();
    await rtdbPatch(`users/${pid}`, {
      pid,
      balance: newBal,
      total_deposit: newDep,
      createdAt: cur?.createdAt || now,
      lastSeen: cur?.lastSeen || now,
      lastAdjusted: now,
      status: cur?.status || "active",
      blockedReason: cur?.blockedReason || ""
    });
    await writeActivityLog({
      actorId: session.adminId,
      actorName: session.adminName,
      actorRole: session.role,
      action: "users.adjustBalance",
      target: pid,
      details: `Adjusted balance by ${delta > 0 ? "+" : ""}${delta} (new: \u09F3${newBal})`,
      status: "success"
    });
    return ok({ pid, balance: newBal });
  }
  if (action === "users.setBalance") {
    if (!hasPerm("edit_balance")) return deny(String(b.pid || ""), "Edit balance permission required");
    const pid = String(b.pid || "").trim();
    const amt = Math.round(Number(b.amount));
    if (!/^[A-Za-z0-9_-]{3,32}$/.test(pid)) return fail(400, "Invalid pid");
    if (!isFinite(amt) || amt < 0) return fail(400, "Invalid amount");
    await rtdbPatch(`users/${pid}`, { pid, balance: amt, lastAdjusted: Date.now() });
    await writeActivityLog({
      actorId: session.adminId,
      actorName: session.adminName,
      actorRole: session.role,
      action: "users.setBalance",
      target: pid,
      details: `Set balance to \u09F3${amt}`,
      status: "success"
    });
    return ok({ pid, balance: amt });
  }
  if (action === "users.toggleBlock") {
    if (!hasPerm("block_user")) return deny(String(b.pid || ""), "Block/Unblock user permission required");
    const pid = String(b.pid || "").trim();
    if (!/^[A-Za-z0-9_-]{3,32}$/.test(pid)) return fail(400, "Invalid pid");
    const user = await rtdbGet(`users/${pid}`);
    if (!user) return fail(404, "User not found");
    const nextStatus = user.status === "blocked" ? "active" : "blocked";
    await rtdbPatch(`users/${pid}`, { status: nextStatus, lastAdjusted: Date.now() });
    await writeActivityLog({
      actorId: session.adminId,
      actorName: session.adminName,
      actorRole: session.role,
      action: "users.toggleBlock",
      target: pid,
      details: `User status set to ${nextStatus}`,
      status: "success"
    });
    return ok({ pid, status: nextStatus });
  }
  if (action === "users.delete") {
    if (!hasPerm("delete_user")) return deny(String(b.pid || ""), "Delete user permission required");
    const pid = String(b.pid || "").trim();
    if (!/^[A-Za-z0-9_-]{3,32}$/.test(pid)) return fail(400, "Invalid pid");
    await rtdbDelete(`users/${pid}`);
    await writeActivityLog({
      actorId: session.adminId,
      actorName: session.adminName,
      actorRole: session.role,
      action: "users.delete",
      target: pid,
      details: `Deleted user ${pid}`,
      status: "success"
    });
    return ok({ deleted: pid });
  }
  if (action === "deposits.list") {
    if (!hasPerm("view_deposits") && !hasPerm("view_tx_history")) {
      return deny("transactions", "View deposits permission required");
    }
    const val = await rtdbGet("transactions") || {};
    const want = b.status || "pending";
    const list = [];
    Object.entries(val).forEach(([k, t]) => {
      if (t && typeof t === "object" && ("status" in t || "trxId" in t || "amount" in t)) {
        list.push(Object.assign({ txId: k }, t));
      } else if (t && typeof t === "object") {
        Object.entries(t).forEach(([txId, subT]) => {
          if (subT && typeof subT === "object") {
            list.push(Object.assign({ txId: k + "_" + txId }, subT));
          }
        });
      }
    });
    const filtered = list.filter((t) => (t.status || "pending") === want).sort((a, b2) => (b2.timestamp || b2.ts || 0) - (a.timestamp || a.ts || 0)).slice(0, 200);
    return ok({ deposits: filtered });
  }
  if (action === "deposits.approve") {
    if (!hasPerm("approve_deposits")) return deny(String(b.txId || ""), "Approve deposit permission required");
    const txId = String(b.txId || "");
    if (!txId) return fail(400, "txId required");
    let tx = await rtdbGet("transactions/" + txId);
    let path2 = "transactions/" + txId;
    if (!tx) {
      const allVal = await rtdbGet("transactions") || {};
      for (const [k, v] of Object.entries(allVal)) {
        if (k === txId) {
          tx = v;
          path2 = "transactions/" + k;
          break;
        }
        if (v && typeof v === "object" && !("status" in v)) {
          for (const [sk, sv] of Object.entries(v)) {
            if (k + "_" + sk === txId) {
              tx = sv;
              path2 = "transactions/" + k + "/" + sk;
              break;
            }
          }
        }
      }
    }
    if (!tx) return fail(404, "Transaction not found");
    if (tx.status && tx.status !== "pending") return fail(409, "Already processed: " + tx.status);
    const gwMethod = String(tx.method || "bkash").toLowerCase() === "nagad" ? "nagad" : "bkash";
    if (!isMaster && !session.allowedGateways[gwMethod]) {
      return deny(txId, `Not authorized for ${gwMethod.toUpperCase()} gateway`);
    }
    const pid = String(b.pid || tx.pid || tx.wallet || "").trim();
    const amt = Math.round(Number(b.amount != null ? b.amount : tx.amount));
    if (!/^[A-Za-z0-9_-]{3,32}$/.test(pid)) return fail(400, "User PID not found or invalid");
    if (!isFinite(amt) || amt <= 0) return fail(400, "Invalid amount");
    const user = await rtdbGet("users/" + pid) || { balance: 0, total_deposit: 0, createdAt: Date.now() };
    const newBal = (Number(user.balance) || 0) + amt;
    const newDep = (Number(user.total_deposit) || 0) + amt;
    await rtdbPatch("users/" + pid, {
      pid,
      balance: newBal,
      total_deposit: newDep,
      lastAdjusted: Date.now(),
      status: user.status || "active"
    });
    await rtdbPatch(path2, {
      status: "confirmed",
      confirmedAt: Date.now(),
      approvedAt: Date.now(),
      creditedPid: pid,
      creditedAmount: amt,
      processedBy: session.adminName,
      processedById: session.adminId
    });
    await writeActivityLog({
      actorId: session.adminId,
      actorName: session.adminName,
      actorRole: session.role,
      action: "deposits.approve",
      target: `${txId} -> ${pid}`,
      details: `Confirmed ${gwMethod.toUpperCase()} deposit \u09F3${amt} (new bal: \u09F3${newBal})`,
      status: "success"
    });
    return ok({ txId, pid, amount: amt, newBalance: newBal, status: "confirmed" });
  }
  if (action === "deposits.reject") {
    if (!hasPerm("reject_deposits")) return deny(String(b.txId || ""), "Reject deposit permission required");
    const txId = String(b.txId || "");
    if (!txId) return fail(400, "txId required");
    const tx = await rtdbGet("transactions/" + txId);
    if (tx) {
      const gwMethod = String(tx.method || "bkash").toLowerCase() === "nagad" ? "nagad" : "bkash";
      if (!isMaster && !session.allowedGateways[gwMethod]) {
        return deny(txId, `Not authorized for ${gwMethod.toUpperCase()} gateway`);
      }
      if (tx.status && tx.status !== "pending") return fail(409, "Already processed: " + tx.status);
    }
    await rtdbPatch("transactions/" + txId, {
      status: "rejected",
      rejectedAt: Date.now(),
      reason: String(b.reason || "Rejected by admin").slice(0, 300),
      processedBy: session.adminName,
      processedById: session.adminId
    });
    await writeActivityLog({
      actorId: session.adminId,
      actorName: session.adminName,
      actorRole: session.role,
      action: "deposits.reject",
      target: txId,
      details: `Rejected deposit ${txId}`,
      status: "success"
    });
    return ok({ txId, status: "rejected" });
  }
  if (action === "withdrawals.approve") {
    if (!hasPerm("approve_withdrawals")) return deny(String(b.txId || ""), "Approve withdrawal permission required");
    const txId = String(b.txId || "");
    if (!txId) return fail(400, "txId required");
    let tx = await rtdbGet("transactions/" + txId);
    let path2 = "transactions/" + txId;
    if (!tx) {
      const allVal = await rtdbGet("transactions") || {};
      for (const [k, v] of Object.entries(allVal)) {
        if (k === txId) {
          tx = v;
          path2 = "transactions/" + k;
          break;
        }
      }
    }
    if (!tx) return fail(404, "Withdrawal transaction not found");
    if (tx.status && tx.status !== "pending") return fail(409, "Already processed: " + tx.status);
    const gwMethod = String(tx.method || "bkash").toLowerCase() === "nagad" ? "nagad" : "bkash";
    if (!isMaster && !session.allowedGateways[gwMethod]) {
      return deny(txId, `Not authorized for ${gwMethod.toUpperCase()} gateway`);
    }
    const pid = String(b.pid || tx.pid || tx.wallet || "").trim();
    const amt = Math.round(Number(b.amount != null ? b.amount : tx.amount));
    if (!/^[A-Za-z0-9_-]{3,32}$/.test(pid)) return fail(400, "Invalid pid");
    if (!isFinite(amt) || amt <= 0) return fail(400, "Invalid amount");
    const uVal = await rtdbGet("users/" + pid) || {};
    const curBal = Number(uVal.balance) || 0;
    let newBal = curBal;
    if (!tx.withheld) {
      if (curBal < amt) return fail(400, "Insufficient user balance");
      newBal = curBal - amt;
    }
    const newWith = (Number(uVal.total_withdraw) || 0) + amt;
    await rtdbPatch("users/" + pid, {
      balance: newBal,
      total_withdraw: newWith,
      lastAdjusted: Date.now()
    });
    await rtdbPatch(path2, {
      status: "confirmed",
      confirmedAt: Date.now(),
      approvedAt: Date.now(),
      processedBy: session.adminName,
      processedById: session.adminId
    });
    await writeActivityLog({
      actorId: session.adminId,
      actorName: session.adminName,
      actorRole: session.role,
      action: "withdrawals.approve",
      target: `${txId} -> ${pid}`,
      details: `Confirmed withdrawal \u09F3${amt}`,
      status: "success"
    });
    return ok({ txId, pid, amount: amt, status: "confirmed", balance: newBal });
  }
  if (action === "withdrawals.reject") {
    if (!hasPerm("reject_withdrawals")) return deny(String(b.txId || ""), "Reject withdrawal permission required");
    const txId = String(b.txId || "");
    if (!txId) return fail(400, "txId required");
    let tx = await rtdbGet("transactions/" + txId);
    let path2 = "transactions/" + txId;
    if (!tx) {
      const allVal = await rtdbGet("transactions") || {};
      for (const [k, v] of Object.entries(allVal)) {
        if (k === txId) {
          tx = v;
          path2 = "transactions/" + k;
          break;
        }
      }
    }
    if (!tx) return fail(404, "Withdrawal transaction not found");
    if (tx.status && tx.status !== "pending") return fail(409, "Already processed: " + tx.status);
    const gwMethod = String(tx.method || "bkash").toLowerCase() === "nagad" ? "nagad" : "bkash";
    if (!isMaster && !session.allowedGateways[gwMethod]) {
      return deny(txId, `Not authorized for ${gwMethod.toUpperCase()} gateway`);
    }
    const pid = String(b.pid || tx.pid || tx.wallet || "").trim();
    const amt = Math.round(Number(b.amount != null ? b.amount : tx.amount));
    if (tx.withheld && pid && amt > 0) {
      const uVal = await rtdbGet("users/" + pid) || {};
      const curBal = Number(uVal.balance) || 0;
      await rtdbPatch("users/" + pid, {
        balance: curBal + amt,
        lastAdjusted: Date.now()
      });
    }
    await rtdbPatch(path2, {
      status: "rejected",
      rejectedAt: Date.now(),
      reason: String(b.reason || "Rejected by admin").slice(0, 300),
      processedBy: session.adminName,
      processedById: session.adminId
    });
    await writeActivityLog({
      actorId: session.adminId,
      actorName: session.adminName,
      actorRole: session.role,
      action: "withdrawals.reject",
      target: `${txId} -> ${pid}`,
      details: `Rejected withdrawal \u09F3${amt}${tx.withheld ? " (refunded)" : ""}`,
      status: "success"
    });
    return ok({ txId, status: "rejected" });
  }
  if (action === "test.createTx") {
    if (!hasPerm("create_test_tx")) return deny("test.createTx", "Test transaction permission required");
    const kind = b.kind === "withdraw" ? "withdraw" : "deposit";
    const method = b.method === "nagad" ? "nagad" : "bkash";
    const amt = Math.max(10, Math.round(Number(b.amount) || 0));
    const pid = String(b.pid || "").trim();
    if (!/^[A-Za-z0-9_-]{3,32}$/.test(pid)) return fail(400, "Invalid Player ID");
    const chosenWallet = method === "bkash" ? "01854529933" : "01700000000";
    const prefix = kind === "withdraw" ? "WTH_" : "TRX_";
    const txId = prefix + crypto.randomBytes(4).toString("hex").toUpperCase();
    if (kind === "withdraw") {
      const u = await rtdbGet(`users/${pid}`) || {};
      const curBal = Number(u.balance) || 0;
      if (curBal < amt) return fail(400, `\u09AC\u09CD\u09AF\u09AC\u09B9\u09BE\u09B0\u0995\u09BE\u09B0\u09C0\u09B0 \u09AA\u09B0\u09CD\u09AF\u09BE\u09AA\u09CD\u09A4 \u09AC\u09CD\u09AF\u09BE\u09B2\u09C7\u09A8\u09CD\u09B8 \u09A8\u09C7\u0987 (\u09AC\u09B0\u09CD\u09A4\u09AE\u09BE\u09A8: \u09F3${curBal})`);
      await rtdbPatch(`users/${pid}`, { balance: curBal - amt, lastAdjusted: Date.now() });
    }
    await rtdbPut(`transactions/${txId}`, {
      txId,
      trxId: txId,
      wallet: chosenWallet,
      method,
      type: kind === "withdraw" ? "withdraw" : "deposit",
      withheld: kind === "withdraw",
      amount: amt,
      currency: "BDT",
      pid,
      timestamp: Date.now(),
      status: "pending",
      createdBy: session.adminName
    });
    await writeActivityLog({
      actorId: session.adminId,
      actorName: session.adminName,
      actorRole: session.role,
      action: "test.createTx",
      target: `${txId} (${pid})`,
      details: `Created test ${method} ${kind} \u09F3${amt}`,
      status: "success"
    });
    return ok({ txId, kind, method, amount: amt });
  }
  return fail(400, "Unknown action: " + action);
}

// server.ts
var __dirname = path.dirname(fileURLToPath(import.meta.url));
try {
  const assetsDir = path.join(__dirname, "public/assets/aistudio");
  const pubDir = path.join(__dirname, "public");
  if (fs.existsSync(assetsDir)) {
    const extSrc = path.join(assetsDir, "SX_PRO__1__f2b7b262.js");
    const extDest = path.join(pubDir, "extension.js");
    if (fs.existsSync(extSrc) && !fs.existsSync(extDest)) {
      fs.copyFileSync(extSrc, extDest);
    }
  }
} catch (e) {
  console.warn("Asset copy warning:", e);
}
var app = express();
app.use(express.json());
app.post("/api/admin/action", async (req, res) => {
  try {
    const authHeader = req.get("authorization");
    const result = await executeAdminAction(req.body, authHeader);
    return res.status(result.status).json(result.body);
  } catch (e) {
    console.error("Admin action error:", e);
    return res.status(500).json({ ok: false, error: e.message || "Server error" });
  }
});
var resolveFile = (relativePaths) => {
  for (const rel of relativePaths) {
    const full = path.join(__dirname, rel);
    if (fs.existsSync(full)) return full;
  }
  return null;
};
app.get(["/bkash", "/bkash.html"], (req, res) => {
  const filePath = resolveFile(["public/bkash.html", "dist/bkash.html"]);
  if (filePath) {
    res.sendFile(filePath);
  } else {
    res.status(404).send("bKash gateway file not found");
  }
});
app.get(["/nagad", "/nagad.html"], (req, res) => {
  const filePath = resolveFile(["public/nagad.html", "dist/nagad.html"]);
  if (filePath) {
    res.sendFile(filePath);
  } else {
    res.status(404).send("Nagad gateway file not found");
  }
});
app.get(["/extension.js", "/SX_PRO.user.js"], (req, res) => {
  const filePath = resolveFile(["public/extension.js", "dist/extension.js"]);
  if (filePath) {
    res.setHeader("Content-Type", "application/javascript");
    res.sendFile(filePath);
  } else {
    res.status(404).send("Extension script not found");
  }
});
app.get("/admin", (req, res) => {
  res.redirect("/");
});
app.get("/api/health", (req, res) => {
  res.json({ ok: true, status: "healthy", timestamp: Date.now() });
});
var isProduction = process.env.NODE_ENV === "production";
async function startServer() {
  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false }
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, "dist")));
    app.get("*", (req, res) => {
      res.sendFile(path.join(__dirname, "dist", "index.html"));
    });
  }
  const PORT = process.env.PORT || 3e3;
  app.listen(Number(PORT), "0.0.0.0", () => {
    console.log(`Server running on port ${PORT}`);
  });
}
startServer();
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
