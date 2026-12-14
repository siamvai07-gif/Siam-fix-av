/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import crypto from 'crypto';

export const DATABASE_URL = "https://nagad-17cbb-default-rtdb.firebaseio.com";

// Precomputed scrypt hash (salt: "rx-pay-pro-master-v1", keylen: 32) used only when ADMIN_KEY env is unset
const DEFAULT_MASTER_SALT = "rx-pay-pro-master-v1";
const DEFAULT_MASTER_HASH = "85dc5e76ae4d08a0cb116a03d03421232f411f12e95a8db9a8726536042a9c75";

export type AdminPermissionKey =
  | 'page_dashboard'
  | 'page_gateway_settings'
  | 'page_simulator'
  | 'page_docs'
  | 'view_stats'
  | 'view_users'
  | 'create_user'
  | 'edit_balance'
  | 'block_user'
  | 'delete_user'
  | 'view_deposits'
  | 'approve_deposits'
  | 'reject_deposits'
  | 'view_withdrawals'
  | 'approve_withdrawals'
  | 'reject_withdrawals'
  | 'view_tx_history'
  | 'view_messages'
  | 'edit_gateway_numbers'
  | 'edit_gateway_urls'
  | 'create_test_tx';

export type AdminPermissions = Record<AdminPermissionKey, boolean>;

export interface AllowedGateways {
  bkash: boolean;
  nagad: boolean;
}

export interface AdminRecord {
  id: string;
  name: string;
  role: 'admin';
  status: 'active' | 'blocked';
  keyHash?: string;
  keyHint: string;
  permissions: AdminPermissions;
  allowedGateways: AllowedGateways;
  notes: string;
  createdAt: number;
  updatedAt: number;
  lastLoginAt: number | null;
  createdBy: string;
}

export interface SessionPayload {
  role: 'master' | 'admin';
  adminId: string;
  adminName: string;
  permissions: AdminPermissions;
  allowedGateways: AllowedGateways;
}

export const ALL_PERMISSION_KEYS: AdminPermissionKey[] = [
  'page_dashboard',
  'page_gateway_settings',
  'page_simulator',
  'page_docs',
  'view_stats',
  'view_users',
  'create_user',
  'edit_balance',
  'block_user',
  'delete_user',
  'view_deposits',
  'approve_deposits',
  'reject_deposits',
  'view_withdrawals',
  'approve_withdrawals',
  'reject_withdrawals',
  'view_tx_history',
  'view_messages',
  'edit_gateway_numbers',
  'edit_gateway_urls',
  'create_test_tx',
];

export const FULL_PERMISSIONS: AdminPermissions = ALL_PERMISSION_KEYS.reduce((acc, k) => {
  acc[k] = true;
  return acc;
}, {} as AdminPermissions);

export const DEFAULT_ADMIN_PERMISSIONS: AdminPermissions = {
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
  create_test_tx: false,
};

export function sanitizePermissions(raw: any): AdminPermissions {
  const out = { ...DEFAULT_ADMIN_PERMISSIONS };
  if (!raw || typeof raw !== 'object') return out;
  for (const key of ALL_PERMISSION_KEYS) {
    if (key in raw) {
      out[key] = raw[key] === true;
    } else {
      out[key] = false;
    }
  }
  return out;
}

export function sanitizeAllowedGateways(raw: any): AllowedGateways {
  if (!raw || typeof raw !== 'object') return { bkash: true, nagad: true };
  return {
    bkash: raw.bkash !== false,
    nagad: raw.nagad !== false,
  };
}

export function sha256(input: string): string {
  return crypto.createHash('sha256').update(input).digest('hex');
}

export function verifyMasterKey(inputKey: string): boolean {
  if (typeof inputKey !== 'string' || !inputKey) return false;
  const trimmed = inputKey.trim();
  const envKey = process.env.ADMIN_KEY;
  if (envKey && envKey.trim().length > 0) {
    const a = Buffer.from(sha256(trimmed), 'hex');
    const b = Buffer.from(sha256(envKey.trim()), 'hex');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }
  const computed = crypto.scryptSync(trimmed, DEFAULT_MASTER_SALT, 32);
  const expected = Buffer.from(DEFAULT_MASTER_HASH, 'hex');
  return computed.length === expected.length && crypto.timingSafeEqual(computed, expected);
}

export function hashAdminKey(plainKey: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(plainKey.trim(), salt, 32).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyAdminKey(plainKey: string, storedHash: string): boolean {
  if (!plainKey || !storedHash || !storedHash.includes(':')) return false;
  const [salt, expectedHex] = storedHash.split(':');
  if (!salt || !expectedHex) return false;
  try {
    const computed = crypto.scryptSync(plainKey.trim(), salt, 32);
    const expected = Buffer.from(expectedHex, 'hex');
    return computed.length === expected.length && crypto.timingSafeEqual(computed, expected);
  } catch {
    return false;
  }
}

export function generateUniqueAdminKey(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const seg = (len: number) => {
    const bytes = crypto.randomBytes(len);
    let s = '';
    for (let i = 0; i < len; i++) {
      s += alphabet[bytes[i] % alphabet.length];
    }
    return s;
  };
  return `RXA-${seg(4)}-${seg(4)}-${seg(4)}`;
}

export function maskKeyHint(plainKey: string): string {
  const k = plainKey.trim();
  if (k.length <= 8) return '••••' + k.slice(-2);
  return `${k.slice(0, 4)}-••••-${k.slice(-4)}`;
}

export function normBD(raw: any): string | null {
  const s = String(raw == null ? '' : raw).replace(/[\s\-()]/g, '');
  const n = /^(\+?880)/.test(s) ? '0' + s.replace(/^\+?880/, '') : s;
  return /^01[3-9]\d{8}$/.test(n) ? n : null;
}

export function sanitizeNumber(n: any) {
  if (!n) return null;
  const num = normBD(n.number);
  if (!num) return null;
  return {
    id: String(n.id || 'n' + Date.now() + Math.floor(Math.random() * 1000)).replace(/[^A-Za-z0-9_-]/g, ''),
    label: String(n.label || '').slice(0, 40),
    number: num,
    active: n.active !== false,
  };
}

export const isHttpUrl = (u: any) => typeof u === 'string' && /^https?:\/\//i.test(u.trim());

export function sanitizeSettings(s: any) {
  if (!s || typeof s !== 'object') return null;
  const out: any = {};
  out.status = s.status !== false;
  out.demo_balance = Math.max(0, Math.round(Number(s.demo_balance) || 0));
  out.player_logos = Array.isArray(s.player_logos) ? s.player_logos.filter(isHttpUrl).slice(0, 50) : [];
  out.plane_logos = Array.isArray(s.plane_logos) ? s.plane_logos.filter(isHttpUrl).slice(0, 50) : [];
  out.design = typeof s.design === 'string' ? s.design.slice(0, 30) : '';
  out.aviator_url = isHttpUrl(s.aviator_url) ? s.aviator_url.trim() : 'https://meek-blini-39d40d.netlify.app/';
  const APP_BASE = process.env.APP_URL || 'https://ais-pre-n3jhxqdebubcsw2xdhssvs-51941593759.asia-east1.run.app';
  const gw: any = {};
  for (const m of ['bkash', 'nagad']) {
    const g = (s.gateways && s.gateways[m]) || {};
    const def = m === 'bkash' ? `${APP_BASE}/bkash` : `${APP_BASE}/nagad`;
    const numbers = Array.isArray(g.numbers) ? g.numbers.map(sanitizeNumber).filter(Boolean).slice(0, 5) : [];
    gw[m] = {
      enabled: g.enabled !== false,
      url: isHttpUrl(g.url) ? g.url.trim() : def,
      logo_url: isHttpUrl(g.logo_url) ? g.logo_url.trim() : '',
      instructions: typeof g.instructions === 'string' ? g.instructions.slice(0, 2000) : '',
      pick_mode: ['random', 'round_robin', 'fixed'].includes(g.pick_mode) ? g.pick_mode : 'random',
      active_number: typeof g.active_number === 'string' ? g.active_number.slice(0, 64) : '',
      numbers,
    };
  }
  out.gateways = gw;
  out.bkash_url = gw.bkash.url;
  out.nagad_url = gw.nagad.url;
  out.updatedAt = Date.now();
  return out;
}

// Safe RTDB REST helpers
const safeSegment = (seg: string) => encodeURIComponent(seg.replace(/[.#$[\]]/g, '_'));
export const rtdbUrl = (p: string) => {
  const clean = p
    .split('/')
    .filter(Boolean)
    .map(safeSegment)
    .join('/');
  return `${DATABASE_URL}/${clean}.json`;
};

export const rtdbGet = async (p: string) => {
  try {
    const r = await fetch(rtdbUrl(p), { cache: 'no-store' });
    if (!r.ok) return null;
    return await r.json();
  } catch (e) {
    console.warn('RTDB GET error:', p, e);
    return null;
  }
};

export const rtdbPut = async (p: string, body: any) => {
  return await fetch(rtdbUrl(p), {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
};

export const rtdbPatch = async (p: string, body: any) => {
  return await fetch(rtdbUrl(p), {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
};

export const rtdbDelete = async (p: string) => {
  return await fetch(rtdbUrl(p), { method: 'DELETE' });
};

async function writeActivityLog(entry: {
  actorId: string;
  actorName: string;
  actorRole: 'master' | 'admin' | 'anonymous';
  action: string;
  target: string;
  details: string;
  status: 'success' | 'denied' | 'failed';
}) {
  try {
    const ts = Date.now();
    const id = `log_${ts}_${crypto.randomBytes(3).toString('hex')}`;
    await rtdbPut(`admin_logs/${id}`, {
      id,
      actorId: entry.actorId,
      actorName: entry.actorName,
      actorRole: entry.actorRole,
      action: entry.action,
      target: String(entry.target || '').slice(0, 120),
      details: String(entry.details || '').slice(0, 300),
      status: entry.status,
      timestamp: ts,
    });
  } catch (e) {
    console.warn('Activity log write failed:', e);
  }
}

async function revokeSessionsForAdmin(adminId: string) {
  try {
    const all = (await rtdbGet('admin_sessions')) || {};
    const ops: Promise<any>[] = [];
    for (const [tokenHash, sess] of Object.entries(all)) {
      if (sess && typeof sess === 'object' && (sess as any).adminId === adminId) {
        ops.push(rtdbDelete(`admin_sessions/${tokenHash}`));
      }
    }
    await Promise.all(ops);
  } catch (e) {
    console.warn('Session revocation warning:', e);
  }
}

async function mirrorGatewaySettings(gw: any) {
  try {
    if (gw?.bkash) {
      await rtdbPatch('settings/bkash', {
        walletNumber: gw.bkash.active_number || gw.bkash.numbers?.[0]?.number || '01854529933',
        instruction: gw.bkash.instructions || '',
        logoUrl: gw.bkash.logo_url || '',
        numbers: gw.bkash.numbers || [],
      });
    }
    if (gw?.nagad) {
      await rtdbPatch('settings/nagad', {
        walletNumber: gw.nagad.active_number || gw.nagad.numbers?.[0]?.number || '01700000000',
        instruction: gw.nagad.instructions || '',
        logoUrl: gw.nagad.logo_url || '',
        numbers: gw.nagad.numbers || [],
      });
    }
  } catch (e) {
    console.warn('Mirror gateway settings failed:', e);
  }
}

export interface ActionResponse {
  status: number;
  body: Record<string, any>;
}

const ok = (data: Record<string, any> = {}): ActionResponse => ({
  status: 200,
  body: { ok: true, ...data },
});

const fail = (status: number, error: string): ActionResponse => ({
  status,
  body: { ok: false, error },
});

async function resolveSession(bearerToken: string): Promise<{
  valid: boolean;
  error?: string;
  statusCode?: number;
  session?: SessionPayload;
  tokenHash?: string;
}> {
  if (!bearerToken) {
    return { valid: false, statusCode: 401, error: 'Authentication token required' };
  }
  const tokenHash = sha256(bearerToken);
  const sess = await rtdbGet(`admin_sessions/${tokenHash}`);
  if (!sess || typeof sess !== 'object') {
    return { valid: false, statusCode: 401, error: 'Session expired or invalid' };
  }
  if (sess.expiresAt && Date.now() > Number(sess.expiresAt)) {
    await rtdbDelete(`admin_sessions/${tokenHash}`).catch(() => {});
    return { valid: false, statusCode: 401, error: 'Session expired, please login again' };
  }
  if (sess.role === 'master') {
    return {
      valid: true,
      tokenHash,
      session: {
        role: 'master',
        adminId: 'MASTER',
        adminName: 'Super Master Admin',
        permissions: { ...FULL_PERMISSIONS },
        allowedGateways: { bkash: true, nagad: true },
      },
    };
  }

  // Re-fetch sub-admin account on every request so blocks/permission edits enforce immediately
  const adminRec = await rtdbGet(`admins/${sess.adminId}`);
  if (!adminRec || typeof adminRec !== 'object') {
    await rtdbDelete(`admin_sessions/${tokenHash}`).catch(() => {});
    return { valid: false, statusCode: 401, error: 'Admin account no longer exists' };
  }
  if (adminRec.status === 'blocked') {
    await rtdbDelete(`admin_sessions/${tokenHash}`).catch(() => {});
    return { valid: false, statusCode: 403, error: 'আপনার অ্যাডমিন অ্যাকাউন্টটি ব্লক করা হয়েছে' };
  }

  return {
    valid: true,
    tokenHash,
    session: {
      role: 'admin',
      adminId: adminRec.id || sess.adminId,
      adminName: adminRec.name || 'Admin',
      permissions: sanitizePermissions(adminRec.permissions),
      allowedGateways: sanitizeAllowedGateways(adminRec.allowedGateways),
    },
  };
}

export async function executeAdminAction(
  body: any,
  authHeader: string | undefined
): Promise<ActionResponse> {
  const b = body && typeof body === 'object' ? body : {};
  const action = String(b.action || '').trim();

  if (!action) {
    return fail(400, 'Action is required');
  }

  // 1. Login Endpoint (public)
  if (action === 'auth.login') {
    const inputKey = String(b.key || '').trim();
    const routeMode = b.routeMode === 'pro' ? 'pro' : 'admin';

    if (!inputKey) {
      return fail(400, 'Login key is required');
    }

    // Check Master Admin Key first
    if (verifyMasterKey(inputKey)) {
      const token = crypto.randomBytes(32).toString('hex');
      const tokenHash = sha256(token);
      const now = Date.now();
      await rtdbPut(`admin_sessions/${tokenHash}`, {
        tokenHash,
        role: 'master',
        adminId: 'MASTER',
        adminName: 'Super Master Admin',
        createdAt: now,
        expiresAt: now + 12 * 60 * 60 * 1000,
      });
      await writeActivityLog({
        actorId: 'MASTER',
        actorName: 'Super Master Admin',
        actorRole: 'master',
        action: 'auth.login',
        target: routeMode === 'pro' ? '/Pro' : '/',
        details: `Master Admin logged in via ${routeMode === 'pro' ? '/Pro' : '/'}`,
        status: 'success',
      });
      return ok({
        token,
        session: {
          role: 'master',
          adminId: 'MASTER',
          adminName: 'Super Master Admin',
          permissions: { ...FULL_PERMISSIONS },
          allowedGateways: { bkash: true, nagad: true },
        },
      });
    }

    // Sub-admins are NEVER permitted on /Pro Master route
    if (routeMode === 'pro') {
      await writeActivityLog({
        actorId: 'UNKNOWN',
        actorName: 'Unauthorized Attempt',
        actorRole: 'anonymous',
        action: 'auth.login',
        target: '/Pro',
        details: 'Rejected non-master key attempt on /Pro route',
        status: 'denied',
      });
      return fail(403, 'শুধুমাত্র Super Master Admin কী দিয়ে /Pro-তে প্রবেশ করা যাবে');
    }

    // Search sub-admins in RTDB
    const adminsVal = (await rtdbGet('admins')) || {};
    let matchedAdmin: AdminRecord | null = null;
    for (const [id, rec] of Object.entries(adminsVal)) {
      const adm = rec as any;
      if (adm && typeof adm === 'object' && adm.keyHash && verifyAdminKey(inputKey, adm.keyHash)) {
        matchedAdmin = { ...adm, id: adm.id || id };
        break;
      }
    }

    if (!matchedAdmin) {
      await writeActivityLog({
        actorId: 'UNKNOWN',
        actorName: 'Invalid Key',
        actorRole: 'anonymous',
        action: 'auth.login',
        target: '/',
        details: 'Failed login attempt with invalid key',
        status: 'failed',
      });
      return fail(401, 'ভুল Admin Key');
    }

    if (matchedAdmin.status === 'blocked') {
      await writeActivityLog({
        actorId: matchedAdmin.id,
        actorName: matchedAdmin.name,
        actorRole: 'admin',
        action: 'auth.login',
        target: matchedAdmin.id,
        details: 'Blocked admin attempted login',
        status: 'denied',
      });
      return fail(403, 'এই অ্যাডমিন অ্যাকাউন্টটি Master Admin দ্বারা ব্লক করা হয়েছে');
    }

    const token = crypto.randomBytes(32).toString('hex');
    const tokenHash = sha256(token);
    const now = Date.now();
    await rtdbPut(`admin_sessions/${tokenHash}`, {
      tokenHash,
      role: 'admin',
      adminId: matchedAdmin.id,
      adminName: matchedAdmin.name,
      createdAt: now,
      expiresAt: now + 12 * 60 * 60 * 1000,
    });
    await rtdbPatch(`admins/${matchedAdmin.id}`, { lastLoginAt: now });

    await writeActivityLog({
      actorId: matchedAdmin.id,
      actorName: matchedAdmin.name,
      actorRole: 'admin',
      action: 'auth.login',
      target: '/',
      details: 'Sub-admin logged in',
      status: 'success',
    });

    return ok({
      token,
      session: {
        role: 'admin',
        adminId: matchedAdmin.id,
        adminName: matchedAdmin.name,
        permissions: sanitizePermissions(matchedAdmin.permissions),
        allowedGateways: sanitizeAllowedGateways(matchedAdmin.allowedGateways),
      },
    });
  }

  // Extract Bearer token for all protected routes
  let bearer = '';
  if (authHeader && authHeader.toLowerCase().startsWith('bearer ')) {
    bearer = authHeader.slice(7).trim();
  }
  const resolved = await resolveSession(bearer);
  if (!resolved.valid || !resolved.session) {
    return fail(resolved.statusCode || 401, resolved.error || 'Unauthorized');
  }

  const session = resolved.session;
  const isMaster = session.role === 'master';
  const hasPerm = (p: AdminPermissionKey) => isMaster || session.permissions[p] === true;

  if (action === 'auth.session') {
    return ok({ session });
  }

  if (action === 'auth.logout') {
    if (resolved.tokenHash) {
      await rtdbDelete(`admin_sessions/${resolved.tokenHash}`);
    }
    await writeActivityLog({
      actorId: session.adminId,
      actorName: session.adminName,
      actorRole: session.role,
      action: 'auth.logout',
      target: session.adminId,
      details: 'Signed out',
      status: 'success',
    });
    return ok({ loggedOut: true });
  }

  if (action === 'ping') {
    return ok({ project: 'nagad-17cbb', time: Date.now(), role: session.role });
  }

  // Helper to deny & log unauthorized attempts
  const deny = async (target: string, reason: string) => {
    await writeActivityLog({
      actorId: session.adminId,
      actorName: session.adminName,
      actorRole: session.role,
      action,
      target,
      details: `Permission denied: ${reason}`,
      status: 'denied',
    });
    return fail(403, `অনুমতি নেই: ${reason}`);
  };

  // =========================================================================
  // MASTER ADMIN ONLY ROUTES (Manage Admins, Logs, Global Settings)
  // =========================================================================
  if (action === 'admins.list') {
    if (!isMaster) return deny('admins', 'Master Admin access required');
    const val = (await rtdbGet('admins')) || {};
    const admins = Object.entries(val)
      .map(([id, rec]) => {
        const a = rec as any;
        if (!a || typeof a !== 'object') return null;
        return {
          id: a.id || id,
          name: a.name || 'Unnamed Admin',
          role: 'admin',
          status: a.status === 'blocked' ? 'blocked' : 'active',
          keyHint: a.keyHint || 'RXA-••••',
          permissions: sanitizePermissions(a.permissions),
          allowedGateways: sanitizeAllowedGateways(a.allowedGateways),
          notes: a.notes || '',
          createdAt: a.createdAt || 0,
          updatedAt: a.updatedAt || 0,
          lastLoginAt: a.lastLoginAt || null,
          createdBy: a.createdBy || 'MASTER',
        };
      })
      .filter(Boolean)
      .sort((a: any, b: any) => (b.createdAt || 0) - (a.createdAt || 0));
    return ok({ admins });
  }

  if (action === 'admins.create') {
    if (!isMaster) return deny('admins.create', 'Master Admin access required');
    const name = String(b.name || '').trim().slice(0, 60);
    if (name.length < 2) return fail(400, 'অ্যাডমিনের নাম কমপক্ষে ২ অক্ষরের হতে হবে');

    const now = Date.now();
    const id = `adm_${now}_${crypto.randomBytes(2).toString('hex')}`;
    const plainKey = generateUniqueAdminKey();
    const keyHash = hashAdminKey(plainKey);
    const keyHint = maskKeyHint(plainKey);
    const permissions = sanitizePermissions(b.permissions);
    const allowedGateways = sanitizeAllowedGateways(b.allowedGateways);
    const notes = String(b.notes || '').trim().slice(0, 200);

    const record = {
      id,
      name,
      role: 'admin',
      status: 'active',
      keyHash,
      keyHint,
      permissions,
      allowedGateways,
      notes,
      createdAt: now,
      updatedAt: now,
      lastLoginAt: null,
      createdBy: 'MASTER',
    };

    await rtdbPut(`admins/${id}`, record);
    await writeActivityLog({
      actorId: session.adminId,
      actorName: session.adminName,
      actorRole: 'master',
      action: 'admins.create',
      target: `${name} (${id})`,
      details: `Created admin account with key ${keyHint}`,
      status: 'success',
    });

    const { keyHash: _omit, ...safeRecord } = record;
    return ok({ admin: safeRecord, plainKey });
  }

  if (action === 'admins.update') {
    if (!isMaster) return deny(String(b.adminId || ''), 'Master Admin access required');
    const adminId = String(b.adminId || '').trim();
    if (!/^[A-Za-z0-9_-]{3,40}$/.test(adminId)) return fail(400, 'Invalid adminId');
    const existing = await rtdbGet(`admins/${adminId}`);
    if (!existing) return fail(404, 'Admin account not found');

    const name = b.name !== undefined ? String(b.name).trim().slice(0, 60) : existing.name;
    if (!name || name.length < 2) return fail(400, 'Invalid admin name');

    const permissions = b.permissions ? sanitizePermissions(b.permissions) : sanitizePermissions(existing.permissions);
    const allowedGateways = b.allowedGateways ? sanitizeAllowedGateways(b.allowedGateways) : sanitizeAllowedGateways(existing.allowedGateways);
    const notes = b.notes !== undefined ? String(b.notes).trim().slice(0, 200) : (existing.notes || '');

    const patch = {
      name,
      permissions,
      allowedGateways,
      notes,
      updatedAt: Date.now(),
    };
    await rtdbPatch(`admins/${adminId}`, patch);
    await writeActivityLog({
      actorId: session.adminId,
      actorName: session.adminName,
      actorRole: 'master',
      action: 'admins.update',
      target: `${name} (${adminId})`,
      details: `Updated permissions and profile`,
      status: 'success',
    });
    return ok({ adminId, ...patch });
  }

  if (action === 'admins.toggleBlock') {
    if (!isMaster) return deny(String(b.adminId || ''), 'Master Admin access required');
    const adminId = String(b.adminId || '').trim();
    if (!/^[A-Za-z0-9_-]{3,40}$/.test(adminId)) return fail(400, 'Invalid adminId');
    const existing = await rtdbGet(`admins/${adminId}`);
    if (!existing) return fail(404, 'Admin account not found');

    const nextStatus = existing.status === 'blocked' ? 'active' : 'blocked';
    await rtdbPatch(`admins/${adminId}`, { status: nextStatus, updatedAt: Date.now() });
    if (nextStatus === 'blocked') {
      await revokeSessionsForAdmin(adminId);
    }
    await writeActivityLog({
      actorId: session.adminId,
      actorName: session.adminName,
      actorRole: 'master',
      action: nextStatus === 'blocked' ? 'admins.block' : 'admins.unblock',
      target: `${existing.name || adminId} (${adminId})`,
      details: `Status changed to ${nextStatus}`,
      status: 'success',
    });
    return ok({ adminId, status: nextStatus });
  }

  if (action === 'admins.regenerateKey') {
    if (!isMaster) return deny(String(b.adminId || ''), 'Master Admin access required');
    const adminId = String(b.adminId || '').trim();
    if (!/^[A-Za-z0-9_-]{3,40}$/.test(adminId)) return fail(400, 'Invalid adminId');
    const existing = await rtdbGet(`admins/${adminId}`);
    if (!existing) return fail(404, 'Admin account not found');

    const plainKey = generateUniqueAdminKey();
    const keyHash = hashAdminKey(plainKey);
    const keyHint = maskKeyHint(plainKey);

    await rtdbPatch(`admins/${adminId}`, { keyHash, keyHint, updatedAt: Date.now() });
    await revokeSessionsForAdmin(adminId);
    await writeActivityLog({
      actorId: session.adminId,
      actorName: session.adminName,
      actorRole: 'master',
      action: 'admins.regenerateKey',
      target: `${existing.name || adminId} (${adminId})`,
      details: `Regenerated login key (${keyHint}) and revoked old sessions`,
      status: 'success',
    });
    return ok({ adminId, keyHint, plainKey });
  }

  if (action === 'admins.delete') {
    if (!isMaster) return deny(String(b.adminId || ''), 'Master Admin access required');
    const adminId = String(b.adminId || '').trim();
    if (!/^[A-Za-z0-9_-]{3,40}$/.test(adminId)) return fail(400, 'Invalid adminId');
    const existing = await rtdbGet(`admins/${adminId}`);
    await revokeSessionsForAdmin(adminId);
    await rtdbDelete(`admins/${adminId}`);
    await writeActivityLog({
      actorId: session.adminId,
      actorName: session.adminName,
      actorRole: 'master',
      action: 'admins.delete',
      target: `${existing?.name || adminId} (${adminId})`,
      details: 'Permanently removed admin account',
      status: 'success',
    });
    return ok({ deleted: adminId });
  }

  if (action === 'logs.list') {
    if (!isMaster) return deny('admin_logs', 'Master Admin access required');
    const val = (await rtdbGet('admin_logs')) || {};
    const logs = Object.values(val)
      .filter((l: any) => l && typeof l === 'object')
      .sort((a: any, b2: any) => (b2.timestamp || 0) - (a.timestamp || 0))
      .slice(0, 300);
    return ok({ logs });
  }

  if (action === 'settings.saveGlobal' || action === 'settings.save') {
    if (!isMaster) return deny('settings/global', 'Only Master Admin can edit global settings');
    const clean = sanitizeSettings(b.settings);
    if (!clean) return fail(400, 'Invalid settings payload');
    await rtdbPatch('settings/global', clean);
    await mirrorGatewaySettings(clean.gateways);
    await writeActivityLog({
      actorId: session.adminId,
      actorName: session.adminName,
      actorRole: 'master',
      action: 'settings.saveGlobal',
      target: 'settings/global',
      details: `Updated global settings & gateways (status=${clean.status ? 'on' : 'off'})`,
      status: 'success',
    });
    return ok({ saved: true, updatedAt: clean.updatedAt });
  }

  // =========================================================================
  // PERMISSION-PROTECTED ADMIN OPERATIONS
  // =========================================================================
  if (action === 'settings.saveGateways') {
    if (!hasPerm('page_gateway_settings') || (!hasPerm('edit_gateway_numbers') && !hasPerm('edit_gateway_urls'))) {
      return deny('settings/gateways', 'Gateway settings permission required');
    }
    const currentGlobal = (await rtdbGet('settings/global')) || {};
    const currentGateways = currentGlobal.gateways || { bkash: {}, nagad: {} };
    const incoming = b.gateways || {};
    const APP_BASE = process.env.APP_URL || 'https://ais-pre-n3jhxqdebubcsw2xdhssvs-51941593759.asia-east1.run.app';

    const updatedGateways: any = { ...currentGateways };
    for (const m of ['bkash', 'nagad'] as const) {
      if (!isMaster && !session.allowedGateways[m]) continue;
      const gIn = incoming[m] || {};
      const gCur = currentGateways[m] || {};
      const nextGw = { ...gCur };

      if (hasPerm('edit_gateway_urls')) {
        const def = m === 'bkash' ? `${APP_BASE}/bkash` : `${APP_BASE}/nagad`;
        nextGw.enabled = gIn.enabled !== false;
        nextGw.url = isHttpUrl(gIn.url) ? gIn.url.trim() : (gCur.url || def);
        nextGw.logo_url = isHttpUrl(gIn.logo_url) ? gIn.logo_url.trim() : (gIn.logo_url === '' ? '' : gCur.logo_url || '');
        nextGw.instructions = typeof gIn.instructions === 'string' ? gIn.instructions.slice(0, 2000) : (gCur.instructions || '');
      }
      if (hasPerm('edit_gateway_numbers')) {
        nextGw.pick_mode = ['random', 'round_robin', 'fixed'].includes(gIn.pick_mode) ? gIn.pick_mode : (gCur.pick_mode || 'random');
        nextGw.active_number = typeof gIn.active_number === 'string' ? gIn.active_number.slice(0, 64) : (gCur.active_number || '');
        nextGw.numbers = Array.isArray(gIn.numbers) ? gIn.numbers.map(sanitizeNumber).filter(Boolean).slice(0, 5) : (gCur.numbers || []);
      }
      updatedGateways[m] = nextGw;
    }

    const patch: any = {
      gateways: updatedGateways,
      bkash_url: updatedGateways.bkash?.url || currentGlobal.bkash_url || '',
      nagad_url: updatedGateways.nagad?.url || currentGlobal.nagad_url || '',
      updatedAt: Date.now(),
    };
    await rtdbPatch('settings/global', patch);
    await mirrorGatewaySettings(updatedGateways);
    await writeActivityLog({
      actorId: session.adminId,
      actorName: session.adminName,
      actorRole: session.role,
      action: 'settings.saveGateways',
      target: 'settings/global/gateways',
      details: 'Updated permitted gateway configurations',
      status: 'success',
    });
    return ok({ saved: true, updatedAt: patch.updatedAt });
  }

  if (action === 'users.create') {
    if (!hasPerm('create_user')) return deny(String(b.pid || ''), 'Create user permission required');
    const pid = String(b.pid || '').trim();
    const bal = Math.max(0, Math.round(Number(b.balance) || 0));
    if (!/^[A-Za-z0-9_-]{3,32}$/.test(pid)) return fail(400, 'Invalid Player ID (3-32 alphanumeric chars)');

    const existing = await rtdbGet(`users/${pid}`);
    if (existing) return fail(409, 'এই Player ID আগেই আছে');

    const now = Date.now();
    await rtdbPut(`users/${pid}`, {
      pid,
      balance: bal,
      total_deposit: bal,
      createdAt: now,
      lastSeen: now,
      lastAdjusted: now,
      status: 'active',
      blockedReason: '',
    });

    await writeActivityLog({
      actorId: session.adminId,
      actorName: session.adminName,
      actorRole: session.role,
      action: 'users.create',
      target: pid,
      details: `Created user ${pid} with balance ৳${bal}`,
      status: 'success',
    });
    return ok({ pid, balance: bal });
  }

  if (action === 'users.adjustBalance') {
    if (!hasPerm('edit_balance')) return deny(String(b.pid || ''), 'Edit balance permission required');
    const pid = String(b.pid || '').trim();
    const delta = Number(b.delta);
    if (!/^[A-Za-z0-9_-]{3,32}$/.test(pid)) return fail(400, 'Invalid Player ID');
    if (!isFinite(delta) || delta === 0) return fail(400, 'সঠিক পরিমাণ দিন');

    const cur = (await rtdbGet(`users/${pid}`)) || null;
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
      status: cur?.status || 'active',
      blockedReason: cur?.blockedReason || '',
    });

    await writeActivityLog({
      actorId: session.adminId,
      actorName: session.adminName,
      actorRole: session.role,
      action: 'users.adjustBalance',
      target: pid,
      details: `Adjusted balance by ${delta > 0 ? '+' : ''}${delta} (new: ৳${newBal})`,
      status: 'success',
    });
    return ok({ pid, balance: newBal });
  }

  if (action === 'users.setBalance') {
    if (!hasPerm('edit_balance')) return deny(String(b.pid || ''), 'Edit balance permission required');
    const pid = String(b.pid || '').trim();
    const amt = Math.round(Number(b.amount));
    if (!/^[A-Za-z0-9_-]{3,32}$/.test(pid)) return fail(400, 'Invalid pid');
    if (!isFinite(amt) || amt < 0) return fail(400, 'Invalid amount');
    await rtdbPatch(`users/${pid}`, { pid, balance: amt, lastAdjusted: Date.now() });
    await writeActivityLog({
      actorId: session.adminId,
      actorName: session.adminName,
      actorRole: session.role,
      action: 'users.setBalance',
      target: pid,
      details: `Set balance to ৳${amt}`,
      status: 'success',
    });
    return ok({ pid, balance: amt });
  }

  if (action === 'users.toggleBlock') {
    if (!hasPerm('block_user')) return deny(String(b.pid || ''), 'Block/Unblock user permission required');
    const pid = String(b.pid || '').trim();
    if (!/^[A-Za-z0-9_-]{3,32}$/.test(pid)) return fail(400, 'Invalid pid');
    const user = await rtdbGet(`users/${pid}`);
    if (!user) return fail(404, 'User not found');
    const nextStatus = user.status === 'blocked' ? 'active' : 'blocked';
    await rtdbPatch(`users/${pid}`, { status: nextStatus, lastAdjusted: Date.now() });
    await writeActivityLog({
      actorId: session.adminId,
      actorName: session.adminName,
      actorRole: session.role,
      action: 'users.toggleBlock',
      target: pid,
      details: `User status set to ${nextStatus}`,
      status: 'success',
    });
    return ok({ pid, status: nextStatus });
  }

  if (action === 'users.delete') {
    if (!hasPerm('delete_user')) return deny(String(b.pid || ''), 'Delete user permission required');
    const pid = String(b.pid || '').trim();
    if (!/^[A-Za-z0-9_-]{3,32}$/.test(pid)) return fail(400, 'Invalid pid');
    await rtdbDelete(`users/${pid}`);
    await writeActivityLog({
      actorId: session.adminId,
      actorName: session.adminName,
      actorRole: session.role,
      action: 'users.delete',
      target: pid,
      details: `Deleted user ${pid}`,
      status: 'success',
    });
    return ok({ deleted: pid });
  }

  if (action === 'deposits.list') {
    if (!hasPerm('view_deposits') && !hasPerm('view_tx_history')) {
      return deny('transactions', 'View deposits permission required');
    }
    const val = (await rtdbGet('transactions')) || {};
    const want = b.status || 'pending';
    const list: any[] = [];
    Object.entries(val).forEach(([k, t]) => {
      if (t && typeof t === 'object' && ('status' in t || 'trxId' in t || 'amount' in t)) {
        list.push(Object.assign({ txId: k }, t));
      } else if (t && typeof t === 'object') {
        Object.entries(t as any).forEach(([txId, subT]) => {
          if (subT && typeof subT === 'object') {
            list.push(Object.assign({ txId: k + '_' + txId }, subT));
          }
        });
      }
    });
    const filtered = list
      .filter((t) => (t.status || 'pending') === want)
      .sort((a, b2) => (b2.timestamp || b2.ts || 0) - (a.timestamp || a.ts || 0))
      .slice(0, 200);
    return ok({ deposits: filtered });
  }

  if (action === 'deposits.approve') {
    if (!hasPerm('approve_deposits')) return deny(String(b.txId || ''), 'Approve deposit permission required');
    const txId = String(b.txId || '');
    if (!txId) return fail(400, 'txId required');

    let tx = await rtdbGet('transactions/' + txId);
    let path = 'transactions/' + txId;
    if (!tx) {
      const allVal = (await rtdbGet('transactions')) || {};
      for (const [k, v] of Object.entries(allVal)) {
        if (k === txId) {
          tx = v;
          path = 'transactions/' + k;
          break;
        }
        if (v && typeof v === 'object' && !('status' in v)) {
          for (const [sk, sv] of Object.entries(v as any)) {
            if (k + '_' + sk === txId) {
              tx = sv;
              path = 'transactions/' + k + '/' + sk;
              break;
            }
          }
        }
      }
    }

    if (!tx) return fail(404, 'Transaction not found');
    if (tx.status && tx.status !== 'pending') return fail(409, 'Already processed: ' + tx.status);

    const gwMethod = String(tx.method || 'bkash').toLowerCase() === 'nagad' ? 'nagad' : 'bkash';
    if (!isMaster && !session.allowedGateways[gwMethod]) {
      return deny(txId, `Not authorized for ${gwMethod.toUpperCase()} gateway`);
    }

    const pid = String(b.pid || tx.pid || tx.wallet || '').trim();
    const amt = Math.round(Number(b.amount != null ? b.amount : tx.amount));
    if (!/^[A-Za-z0-9_-]{3,32}$/.test(pid)) return fail(400, 'User PID not found or invalid');
    if (!isFinite(amt) || amt <= 0) return fail(400, 'Invalid amount');

    const user = (await rtdbGet('users/' + pid)) || { balance: 0, total_deposit: 0, createdAt: Date.now() };
    const newBal = (Number(user.balance) || 0) + amt;
    const newDep = (Number(user.total_deposit) || 0) + amt;

    await rtdbPatch('users/' + pid, {
      pid,
      balance: newBal,
      total_deposit: newDep,
      lastAdjusted: Date.now(),
      status: user.status || 'active',
    });

    await rtdbPatch(path, {
      status: 'confirmed',
      confirmedAt: Date.now(),
      approvedAt: Date.now(),
      creditedPid: pid,
      creditedAmount: amt,
      processedBy: session.adminName,
      processedById: session.adminId,
    });

    await writeActivityLog({
      actorId: session.adminId,
      actorName: session.adminName,
      actorRole: session.role,
      action: 'deposits.approve',
      target: `${txId} -> ${pid}`,
      details: `Confirmed ${gwMethod.toUpperCase()} deposit ৳${amt} (new bal: ৳${newBal})`,
      status: 'success',
    });

    return ok({ txId, pid, amount: amt, newBalance: newBal, status: 'confirmed' });
  }

  if (action === 'deposits.reject') {
    if (!hasPerm('reject_deposits')) return deny(String(b.txId || ''), 'Reject deposit permission required');
    const txId = String(b.txId || '');
    if (!txId) return fail(400, 'txId required');

    const tx = await rtdbGet('transactions/' + txId);
    if (tx) {
      const gwMethod = String(tx.method || 'bkash').toLowerCase() === 'nagad' ? 'nagad' : 'bkash';
      if (!isMaster && !session.allowedGateways[gwMethod]) {
        return deny(txId, `Not authorized for ${gwMethod.toUpperCase()} gateway`);
      }
      if (tx.status && tx.status !== 'pending') return fail(409, 'Already processed: ' + tx.status);
    }

    await rtdbPatch('transactions/' + txId, {
      status: 'rejected',
      rejectedAt: Date.now(),
      reason: String(b.reason || 'Rejected by admin').slice(0, 300),
      processedBy: session.adminName,
      processedById: session.adminId,
    });

    await writeActivityLog({
      actorId: session.adminId,
      actorName: session.adminName,
      actorRole: session.role,
      action: 'deposits.reject',
      target: txId,
      details: `Rejected deposit ${txId}`,
      status: 'success',
    });
    return ok({ txId, status: 'rejected' });
  }

  if (action === 'withdrawals.approve') {
    if (!hasPerm('approve_withdrawals')) return deny(String(b.txId || ''), 'Approve withdrawal permission required');
    const txId = String(b.txId || '');
    if (!txId) return fail(400, 'txId required');

    let tx = await rtdbGet('transactions/' + txId);
    let path = 'transactions/' + txId;
    if (!tx) {
      const allVal = (await rtdbGet('transactions')) || {};
      for (const [k, v] of Object.entries(allVal)) {
        if (k === txId) {
          tx = v;
          path = 'transactions/' + k;
          break;
        }
      }
    }
    if (!tx) return fail(404, 'Withdrawal transaction not found');
    if (tx.status && tx.status !== 'pending') return fail(409, 'Already processed: ' + tx.status);

    const gwMethod = String(tx.method || 'bkash').toLowerCase() === 'nagad' ? 'nagad' : 'bkash';
    if (!isMaster && !session.allowedGateways[gwMethod]) {
      return deny(txId, `Not authorized for ${gwMethod.toUpperCase()} gateway`);
    }

    const pid = String(b.pid || tx.pid || tx.wallet || '').trim();
    const amt = Math.round(Number(b.amount != null ? b.amount : tx.amount));
    if (!/^[A-Za-z0-9_-]{3,32}$/.test(pid)) return fail(400, 'Invalid pid');
    if (!isFinite(amt) || amt <= 0) return fail(400, 'Invalid amount');

    const uVal = (await rtdbGet('users/' + pid)) || {};
    const curBal = Number(uVal.balance) || 0;

    let newBal = curBal;
    if (!tx.withheld) {
      if (curBal < amt) return fail(400, 'Insufficient user balance');
      newBal = curBal - amt;
    }
    const newWith = (Number(uVal.total_withdraw) || 0) + amt;

    await rtdbPatch('users/' + pid, {
      balance: newBal,
      total_withdraw: newWith,
      lastAdjusted: Date.now(),
    });

    await rtdbPatch(path, {
      status: 'confirmed',
      confirmedAt: Date.now(),
      approvedAt: Date.now(),
      processedBy: session.adminName,
      processedById: session.adminId,
    });

    await writeActivityLog({
      actorId: session.adminId,
      actorName: session.adminName,
      actorRole: session.role,
      action: 'withdrawals.approve',
      target: `${txId} -> ${pid}`,
      details: `Confirmed withdrawal ৳${amt}`,
      status: 'success',
    });
    return ok({ txId, pid, amount: amt, status: 'confirmed', balance: newBal });
  }

  if (action === 'withdrawals.reject') {
    if (!hasPerm('reject_withdrawals')) return deny(String(b.txId || ''), 'Reject withdrawal permission required');
    const txId = String(b.txId || '');
    if (!txId) return fail(400, 'txId required');

    let tx = await rtdbGet('transactions/' + txId);
    let path = 'transactions/' + txId;
    if (!tx) {
      const allVal = (await rtdbGet('transactions')) || {};
      for (const [k, v] of Object.entries(allVal)) {
        if (k === txId) {
          tx = v;
          path = 'transactions/' + k;
          break;
        }
      }
    }
    if (!tx) return fail(404, 'Withdrawal transaction not found');
    if (tx.status && tx.status !== 'pending') return fail(409, 'Already processed: ' + tx.status);

    const gwMethod = String(tx.method || 'bkash').toLowerCase() === 'nagad' ? 'nagad' : 'bkash';
    if (!isMaster && !session.allowedGateways[gwMethod]) {
      return deny(txId, `Not authorized for ${gwMethod.toUpperCase()} gateway`);
    }

    const pid = String(b.pid || tx.pid || tx.wallet || '').trim();
    const amt = Math.round(Number(b.amount != null ? b.amount : tx.amount));

    if (tx.withheld && pid && amt > 0) {
      const uVal = (await rtdbGet('users/' + pid)) || {};
      const curBal = Number(uVal.balance) || 0;
      await rtdbPatch('users/' + pid, {
        balance: curBal + amt,
        lastAdjusted: Date.now(),
      });
    }

    await rtdbPatch(path, {
      status: 'rejected',
      rejectedAt: Date.now(),
      reason: String(b.reason || 'Rejected by admin').slice(0, 300),
      processedBy: session.adminName,
      processedById: session.adminId,
    });

    await writeActivityLog({
      actorId: session.adminId,
      actorName: session.adminName,
      actorRole: session.role,
      action: 'withdrawals.reject',
      target: `${txId} -> ${pid}`,
      details: `Rejected withdrawal ৳${amt}${tx.withheld ? ' (refunded)' : ''}`,
      status: 'success',
    });
    return ok({ txId, status: 'rejected' });
  }

  if (action === 'test.createTx') {
    if (!hasPerm('create_test_tx')) return deny('test.createTx', 'Test transaction permission required');
    const kind = b.kind === 'withdraw' ? 'withdraw' : 'deposit';
    const method = b.method === 'nagad' ? 'nagad' : 'bkash';
    const amt = Math.max(10, Math.round(Number(b.amount) || 0));
    const pid = String(b.pid || '').trim();
    if (!/^[A-Za-z0-9_-]{3,32}$/.test(pid)) return fail(400, 'Invalid Player ID');

    const chosenWallet = method === 'bkash' ? '01854529933' : '01700000000';
    const prefix = kind === 'withdraw' ? 'WTH_' : 'TRX_';
    const txId = prefix + crypto.randomBytes(4).toString('hex').toUpperCase();

    if (kind === 'withdraw') {
      const u = (await rtdbGet(`users/${pid}`)) || {};
      const curBal = Number(u.balance) || 0;
      if (curBal < amt) return fail(400, `ব্যবহারকারীর পর্যাপ্ত ব্যালেন্স নেই (বর্তমান: ৳${curBal})`);
      await rtdbPatch(`users/${pid}`, { balance: curBal - amt, lastAdjusted: Date.now() });
    }

    await rtdbPut(`transactions/${txId}`, {
      txId,
      trxId: txId,
      wallet: chosenWallet,
      method,
      type: kind === 'withdraw' ? 'withdraw' : 'deposit',
      withheld: kind === 'withdraw',
      amount: amt,
      currency: 'BDT',
      pid,
      timestamp: Date.now(),
      status: 'pending',
      createdBy: session.adminName,
    });

    await writeActivityLog({
      actorId: session.adminId,
      actorName: session.adminName,
      actorRole: session.role,
      action: 'test.createTx',
      target: `${txId} (${pid})`,
      details: `Created test ${method} ${kind} ৳${amt}`,
      status: 'success',
    });
    return ok({ txId, kind, method, amount: amt });
  }

  return fail(400, 'Unknown action: ' + action);
}
