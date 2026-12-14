/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { initializeApp } from 'firebase/app';
import {
  getDatabase, ref, onValue, get, set, update
} from 'firebase/database';
import {
  Shield, Users, Wallet, TrendingUp, Clock, Plane, Receipt, Sliders,
  Mail, LogOut, Plus, Check, Trash2, Ban, Crown, Lock,
  Unlock, Copy, ExternalLink, AlertCircle, CheckCircle2, Globe, Cloud, Download, Settings,
  Smartphone, Eye, Send, ArrowRight, X, ArrowUpRight
} from 'lucide-react';
import ProMasterPanel, {
  AdminPermissionKey,
  AdminPermissions,
  AllowedGateways,
  DEFAULT_SUB_ADMIN_PERMISSIONS
} from './ProMasterPanel';

const firebaseConfig = {
  apiKey: "AIzaSyAUzefLXQPVDu4yjDld0VASWqqs9MbtnB8",
  authDomain: "nagad-17cbb.firebaseapp.com",
  databaseURL: "https://nagad-17cbb-default-rtdb.firebaseio.com",
  projectId: "nagad-17cbb",
  storageBucket: "nagad-17cbb.firebasestorage.app",
  messagingSenderId: "728810825239",
  appId: "1:728810825239:web:5d19ab354464e33e87de52",
  measurementId: "G-RX4CZ26WT1"
};

const appInstance = initializeApp(firebaseConfig);
const db = getDatabase(appInstance);

interface SessionState {
  role: 'master' | 'admin';
  adminId: string;
  adminName: string;
  permissions: AdminPermissions;
  allowedGateways: AllowedGateways;
}

function normalizeRoute(pathname: string): '/' | '/Pro' {
  const p = (pathname || '/').toLowerCase();
  if (p === '/pro' || p.startsWith('/pro/')) return '/Pro';
  return '/';
}

export default function App() {
  // SPA Route state (/ or /Pro)
  const [routePath, setRoutePath] = useState<'/' | '/Pro'>(() => {
    if (typeof window !== 'undefined') {
      return normalizeRoute(window.location.pathname);
    }
    return '/';
  });

  // In-memory auth session only (never stored in localStorage/sessionStorage)
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [session, setSession] = useState<SessionState | null>(null);
  const [keyInput, setKeyInput] = useState("");
  const [loginError, setLoginError] = useState("");
  const [loggingIn, setLoggingIn] = useState(false);

  const [tab, setTab] = useState<string>("admin"); // admin | settings | simulator | docs

  // Admin state
  const [users, setUsers] = useState<any[]>([]);
  const [deposits, setDeposits] = useState<any[]>([]);
  const [withdrawals, setWithdrawals] = useState<any[]>([]);
  const [allTransactions, setAllTransactions] = useState<any[]>([]);
  const [txSubTab, setTxSubTab] = useState<'deposits' | 'withdrawals' | 'history'>('deposits');
  const [messages, setMessages] = useState<any[]>([]);
  const [settings, setSettings] = useState<any>({
    status: true,
    demo_balance: 5000,
    aviator_url: "https://meek-blini-39d40d.netlify.app/",
    design: "",
    player_logos: [],
    plane_logos: [],
    gateways: {
      bkash: { enabled: true, url: "", logo_url: "", instructions: "", pick_mode: "random", active_number: "", numbers: [] },
      nagad: { enabled: true, url: "", logo_url: "", instructions: "", pick_mode: "random", active_number: "", numbers: [] }
    }
  });
  const [liveCount, setLiveCount] = useState<number>(0);
  const [connected, setConnected] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [confirmDeletePid, setConfirmDeletePid] = useState<string | null>(null);

  // Balance tab state
  const [targetPid, setTargetPid] = useState("");
  const [balanceAmount, setBalanceAmount] = useState("");
  const [balanceMsg, setBalanceMsg] = useState({ text: "", type: "" });

  // Create user state
  const [newPid, setNewPid] = useState("");
  const [newBal, setNewBal] = useState("");
  const [userMsg, setUserMsg] = useState({ text: "", type: "" });

  // Toast
  const [toast, setToast] = useState({ show: false, text: "", type: "ok" });

  // Gateway test & preview state
  const liveOrigin = typeof window !== 'undefined' ? window.location.origin : 'https://ais-pre-n3jhxqdebubcsw2xdhssvs-51941593759.asia-east1.run.app';
  const [testPid, setTestPid] = useState("n74920158");
  const [testAmount, setTestAmount] = useState(1000);
  const [previewModal, setPreviewModal] = useState<{ open: boolean; url: string; title: string }>({
    open: false,
    url: "",
    title: ""
  });

  // Simulator state
  const [simPid] = useState<string>(() => {
    let p = localStorage.getItem("rx_sim_pid");
    if (!p) {
      p = "n" + Math.floor(10000000 + Math.random() * 89999999);
      localStorage.setItem("rx_sim_pid", p);
    }
    return p;
  });
  const [simBalance, setSimBalance] = useState<number>(0);
  const [simBet, setSimBet] = useState<number>(1000);
  const [simPlaying, setSimPlaying] = useState<boolean>(false);
  const [simMultiplier, setSimMultiplier] = useState<number>(1.00);
  const [simCrashed, setSimCrashed] = useState<boolean>(false);
  const [simWon, setSimWon] = useState<number | null>(null);

  const showToast = useCallback((text: string, type = "ok") => {
    setToast({ show: true, text, type });
    setTimeout(() => setToast(prev => ({ ...prev, show: false })), 3400);
  }, []);

  const copyToClipboard = useCallback((text: string, label: string = "কপি হয়েছে") => {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text);
      showToast(label);
    } else {
      const el = document.createElement("input");
      el.value = text;
      document.body.appendChild(el);
      el.select();
      document.execCommand("copy");
      document.body.removeChild(el);
      showToast(label);
    }
  }, [showToast]);

  const navigateTo = useCallback((target: '/' | '/Pro') => {
    if (typeof window !== 'undefined' && window.location.pathname !== target) {
      window.history.pushState(null, '', target);
    }
    setRoutePath(target);
    setLoginError("");
  }, []);

  // Sync browser back/forward navigation & normalize /pro -> /Pro
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const normalized = normalizeRoute(window.location.pathname);
    if (normalized === '/Pro' && window.location.pathname !== '/Pro') {
      window.history.replaceState(null, '', '/Pro');
    }
    setRoutePath(normalized);

    const onPopState = () => {
      setRoutePath(normalizeRoute(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Permission helpers
  const isMaster = session?.role === 'master';
  const hasPerm = useCallback((perm: AdminPermissionKey): boolean => {
    if (!session) return false;
    if (session.role === 'master') return true;
    return session.permissions?.[perm] === true;
  }, [session]);

  const canGateway = useCallback((method: 'bkash' | 'nagad'): boolean => {
    if (!session) return false;
    if (session.role === 'master') return true;
    return session.allowedGateways?.[method] === true;
  }, [session]);

  const callAdminApi = useCallback(async (action: string, payload: any = {}) => {
    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (authToken && action !== "auth.login") {
        headers["Authorization"] = `Bearer ${authToken}`;
      }

      let res = await fetch("/api/admin/action", {
        method: "POST",
        headers,
        body: JSON.stringify({ action, ...payload })
      });
      if (!res.ok && (res.status === 404 || res.status === 405)) {
        res = await fetch("/.netlify/functions/admin", {
          method: "POST",
          headers,
          body: JSON.stringify({ action, ...payload })
        });
      }

      const data = await res.json().catch(() => ({ ok: false, error: "Invalid server response" }));

      if (action !== "auth.login" && (res.status === 401 || (res.status === 403 && String(data?.error || "").includes("ব্লক")))) {
        setAuthToken(null);
        setSession(null);
        showToast(data?.error || "সেশন শেষ হয়েছে, আবার লগইন করুন", "err");
      }

      return data;
    } catch (e) {
      console.warn("Backend API error:", e);
      return { ok: false, error: String(e) };
    }
  }, [authToken, showToast]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!keyInput.trim()) {
      setLoginError("লগইন কী লিখুন");
      return;
    }
    setLoggingIn(true);
    setLoginError("");
    const res = await callAdminApi("auth.login", {
      key: keyInput.trim(),
      routeMode: routePath === '/Pro' ? 'pro' : 'admin'
    });
    setLoggingIn(false);

    if (res && res.ok && res.token && res.session) {
      setAuthToken(res.token);
      setSession(res.session);
      setKeyInput("");
      setLoginError("");
      showToast(
        res.session.role === 'master'
          ? "Super Master Admin হিসেবে লগইন সফল হয়েছে"
          : `স্বাগতম, ${res.session.adminName}!`
      );
    } else {
      setLoginError(res?.error || "ভুল Admin key");
      setTimeout(() => setLoginError(""), 4000);
    }
  };

  const handleLogout = useCallback(async () => {
    if (authToken) {
      await callAdminApi("auth.logout").catch(() => {});
    }
    setAuthToken(null);
    setSession(null);
    setKeyInput("");
    setUsers([]);
    setDeposits([]);
    setWithdrawals([]);
    setAllTransactions([]);
    setMessages([]);
  }, [authToken, callAdminApi]);

  // Block non-master sessions from accessing /Pro
  useEffect(() => {
    if (session && session.role !== 'master' && routePath === '/Pro') {
      navigateTo('/');
      showToast("শুধুমাত্র Super Master Admin /Pro প্যানেলে প্রবেশ করতে পারবেন", "err");
    }
  }, [session, routePath, navigateTo, showToast]);

  // Real-time sub-admin profile & permission listener (instant block & live permission sync)
  useEffect(() => {
    if (!session || session.role !== 'admin' || !session.adminId) return;
    const admRef = ref(db, "admins/" + session.adminId);
    const unsub = onValue(admRef, (snap) => {
      if (!snap.exists()) {
        setAuthToken(null);
        setSession(null);
        showToast("আপনার অ্যাডমিন অ্যাকাউন্টটি রিমুভ করা হয়েছে", "err");
        return;
      }
      const val = snap.val();
      if (!val || val.status === 'blocked') {
        setAuthToken(null);
        setSession(null);
        showToast("আপনার অ্যাডমিন অ্যাকাউন্টটি Master Admin দ্বারা ব্লক করা হয়েছে", "err");
        return;
      }
      const nextPerms: AdminPermissions = { ...DEFAULT_SUB_ADMIN_PERMISSIONS };
      (Object.keys(DEFAULT_SUB_ADMIN_PERMISSIONS) as AdminPermissionKey[]).forEach((k) => {
        nextPerms[k] = val.permissions?.[k] === true;
      });
      const nextGateways: AllowedGateways = {
        bkash: val.allowedGateways?.bkash !== false,
        nagad: val.allowedGateways?.nagad !== false
      };
      setSession((prev) => {
        if (!prev) return null;
        return {
          ...prev,
          adminName: val.name || prev.adminName,
          permissions: nextPerms,
          allowedGateways: nextGateways
        };
      });
    });
    return () => unsub();
  }, [session?.adminId, session?.role, showToast]);

  // Allowed tabs for current user
  const allowedTabs = useMemo(() => {
    if (!session) return [] as string[];
    const list: string[] = [];
    if (hasPerm('page_dashboard')) list.push('admin');
    if (hasPerm('page_gateway_settings')) list.push('settings');
    if (hasPerm('page_simulator')) list.push('simulator');
    if (hasPerm('page_docs')) list.push('docs');
    return list;
  }, [session, hasPerm]);

  useEffect(() => {
    if (!session) return;
    if (allowedTabs.length > 0 && !allowedTabs.includes(tab)) {
      setTab(allowedTabs[0]);
    }
  }, [session, allowedTabs, tab]);

  // Allowed tx sub-tabs
  const allowedTxSubTabs = useMemo(() => {
    if (!session) return [] as ('deposits' | 'withdrawals' | 'history')[];
    const list: ('deposits' | 'withdrawals' | 'history')[] = [];
    if (hasPerm('view_deposits')) list.push('deposits');
    if (hasPerm('view_withdrawals')) list.push('withdrawals');
    if (hasPerm('view_tx_history')) list.push('history');
    return list;
  }, [session, hasPerm]);

  useEffect(() => {
    if (!session) return;
    if (allowedTxSubTabs.length > 0 && !allowedTxSubTabs.includes(txSubTab)) {
      setTxSubTab(allowedTxSubTabs[0]);
    }
  }, [session, allowedTxSubTabs, txSubTab]);

  // RTDB Listeners (permission-gated)
  useEffect(() => {
    if (!session) return;

    const unsubs: (() => void)[] = [];

    const cRef = ref(db, ".info/connected");
    unsubs.push(onValue(cRef, (snap) => {
      setConnected(!!snap.val());
    }));

    if (isMaster || hasPerm('view_users') || hasPerm('view_stats')) {
      const uRef = ref(db, "users");
      unsubs.push(onValue(uRef, (snap) => {
        const val = snap.val() || {};
        const list = Object.entries(val).map(([pid, u]) => {
          const user = u as any;
          return {
            pid,
            balance: Number(user?.balance) || 0,
            total_deposit: Number(user?.total_deposit) || 0,
            lastSeen: user?.lastSeen || 0,
            createdAt: user?.createdAt || 0,
            status: user?.status || "active",
            blockedReason: user?.blockedReason || ""
          };
        });
        list.sort((a, b) => b.lastSeen - a.lastSeen);
        setUsers(list);
      }));
    } else {
      setUsers([]);
    }

    if (isMaster || hasPerm('page_gateway_settings')) {
      const sRef = ref(db, "settings/global");
      unsubs.push(onValue(sRef, (snap) => {
        const val = snap.val();
        if (val) {
          setSettings((prev: any) => ({
            ...prev,
            ...val,
            gateways: {
              bkash: { enabled: true, url: "", logo_url: "", instructions: "", pick_mode: "random", active_number: "", numbers: [], ...(val.gateways?.bkash || {}) },
              nagad: { enabled: true, url: "", logo_url: "", instructions: "", pick_mode: "random", active_number: "", numbers: [], ...(val.gateways?.nagad || {}) }
            }
          }));
        }
      }));
    }

    if (isMaster || hasPerm('view_stats')) {
      const lRef = ref(db, "live/rounds");
      unsubs.push(onValue(lRef, (snap) => {
        setLiveCount(snap.exists() ? Object.keys(snap.val()).length : 0);
      }));
    } else {
      setLiveCount(0);
    }

    if (isMaster || hasPerm('view_messages')) {
      const mRef = ref(db, "messages");
      unsubs.push(onValue(mRef, (snap) => {
        const val = snap.val() || {};
        const list = Object.entries(val).map(([k, m]) => {
          const msg = m as any;
          return {
            _k: k,
            ...(typeof msg === 'object' && msg ? msg : { text: String(msg) })
          };
        });
        list.sort((a: any, b: any) => (b.timestamp || b.ts || 0) - (a.timestamp || a.ts || 0));
        setMessages(list);
      }));
    } else {
      setMessages([]);
    }

    if (isMaster || hasPerm('view_deposits') || hasPerm('view_withdrawals') || hasPerm('view_tx_history') || hasPerm('view_stats')) {
      const tRef = ref(db, "transactions");
      unsubs.push(onValue(tRef, (snap) => {
        const val = snap.val() || {};
        const list: any[] = [];
        Object.entries(val).forEach(([k, t]) => {
          const tx = t as any;
          if (tx && typeof tx === 'object' && ('status' in tx || 'trxId' in tx || 'amount' in tx)) {
            list.push({ txId: k, ...tx });
          } else if (tx && typeof tx === 'object') {
            Object.entries(tx).forEach(([sk, sv]) => {
              const subTx = sv as any;
              if (subTx && typeof subTx === 'object') {
                list.push({ txId: k + "_" + sk, ...subTx });
              }
            });
          }
        });
        list.sort((a, b) => (b.timestamp || b.ts || 0) - (a.timestamp || a.ts || 0));

        const gatewayAllowed = (tx: any) => {
          const m = String(tx.method || 'bkash').toLowerCase() === 'nagad' ? 'nagad' : 'bkash';
          return canGateway(m);
        };

        const scopedList = isMaster ? list : list.filter(gatewayAllowed);
        setAllTransactions(scopedList);

        const pendingDeps = scopedList.filter(t => (t.status || "pending") === "pending" && t.type !== "withdraw" && t.type !== "withdrawal");
        setDeposits(pendingDeps);

        const pendingWiths = scopedList.filter(t => (t.status || "pending") === "pending" && (t.type === "withdraw" || t.type === "withdrawal"));
        setWithdrawals(pendingWiths);
      }));
    } else {
      setAllTransactions([]);
      setDeposits([]);
      setWithdrawals([]);
    }

    return () => {
      unsubs.forEach(fn => fn());
    };
  }, [session, isMaster, hasPerm, canGateway]);

  // Simulator user sync (only when permitted and authenticated)
  useEffect(() => {
    if (!session || !hasPerm('page_simulator')) return;
    const simRef = ref(db, "users/" + simPid);
    get(simRef).then(snap => {
      if (!snap.exists()) {
        set(simRef, {
          pid: simPid,
          balance: 5000,
          total_deposit: 5000,
          createdAt: Date.now(),
          lastSeen: Date.now(),
          status: "active"
        });
        setSimBalance(5000);
      } else {
        const u = snap.val();
        setSimBalance(Number(u.balance) || 0);
      }
    });

    const unsub = onValue(simRef, snap => {
      if (snap.exists()) {
        const u = snap.val();
        if (typeof u.balance === "number") setSimBalance(u.balance);
      }
    });

    return () => unsub();
  }, [simPid, session, hasPerm]);

  const totalUsers = users.length;
  const totalBalance = users.reduce((acc, u) => acc + u.balance, 0);
  const totalDeposit = users.reduce((acc, u) => acc + u.total_deposit, 0);
  const dayAgo = Date.now() - 86400000;
  const active24h = users.filter(u => u.lastSeen > dayAgo).length;

  // All privileged mutations go strictly through backend API (no client RTDB bypass)
  const handleApplyBalance = async () => {
    if (!hasPerm('edit_balance')) {
      showToast("ব্যালেন্স পরিবর্তনের অনুমতি নেই", "err");
      return;
    }
    if (!targetPid.trim()) {
      setBalanceMsg({ text: "Player ID দিন", type: "err" });
      return;
    }
    const amt = Number(balanceAmount);
    if (isNaN(amt) || amt === 0) {
      setBalanceMsg({ text: "সঠিক পরিমাণ দিন", type: "err" });
      return;
    }

    const res = await callAdminApi("users.adjustBalance", { pid: targetPid.trim(), delta: amt });
    if (res && res.ok) {
      setBalanceMsg({ text: `সফল! নতুন ব্যালেন্স ৳${res.balance}`, type: "ok" });
      showToast(`ব্যালেন্স আপডেট: ৳${res.balance}`);
      setBalanceAmount("");
    } else {
      setBalanceMsg({ text: "ত্রুটি: " + (res?.error || "ব্যর্থ হয়েছে"), type: "err" });
      showToast(res?.error || "ব্যালেন্স আপডেট ব্যর্থ", "err");
    }
  };

  const handleCreateUser = async () => {
    if (!hasPerm('create_user')) {
      showToast("ইউজার তৈরির অনুমতি নেই", "err");
      return;
    }
    if (!newPid.trim()) {
      setUserMsg({ text: "Player ID দিন", type: "err" });
      return;
    }
    const bal = Math.max(0, Number(newBal) || 0);
    const res = await callAdminApi("users.create", { pid: newPid.trim(), balance: bal });
    if (res && res.ok) {
      setUserMsg({ text: "ইউজার সফলভাবে তৈরি হয়েছে", type: "ok" });
      showToast("ইউজার তৈরি: " + newPid.trim());
      setNewPid("");
      setNewBal("");
    } else {
      setUserMsg({ text: "ত্রুটি: " + (res?.error || "ব্যর্থ হয়েছে"), type: "err" });
      showToast(res?.error || "ইউজার তৈরি ব্যর্থ", "err");
    }
  };

  const handleApproveDeposit = async (tx: any) => {
    if (!hasPerm('approve_deposits')) {
      showToast("ডিপোজিট কনফার্ম করার অনুমতি নেই", "err");
      return;
    }
    const pid = tx.pid || tx.wallet;
    const amt = Number(tx.amount) || 0;
    if (!pid || amt <= 0) {
      showToast("ডিপোজিট ডেটায় PID বা amount নেই", "err");
      return;
    }
    if (tx.status && tx.status !== "pending") {
      showToast("এই ডিপোজিট ইতিমধ্যে " + tx.status + " হয়েছে!", "err");
      return;
    }

    const res = await callAdminApi("deposits.approve", { txId: tx.txId, pid, amount: amt });
    if (res && res.ok) {
      showToast(`ডিপোজিট সফলভাবে নিশ্চিত করা হয়েছে! ৳${amt} ক্রেডিট হয়েছে`);
    } else {
      showToast(res?.error || "ডিপোজিট অনুমোদন ব্যর্থ হয়েছে", "err");
    }
  };

  const handleRejectDeposit = async (txId: string) => {
    if (!hasPerm('reject_deposits')) {
      showToast("ডিপোজিট রিজেক্ট করার অনুমতি নেই", "err");
      return;
    }
    const res = await callAdminApi("deposits.reject", { txId });
    if (res && res.ok) {
      showToast("ডিপোজিট রিজেক্ট করা হয়েছে");
    } else {
      showToast(res?.error || "ডিপোজিট রিজেক্ট ব্যর্থ হয়েছে", "err");
    }
  };

  const handleApproveWithdrawal = async (tx: any) => {
    if (!hasPerm('approve_withdrawals')) {
      showToast("উইথড্র কনফার্ম করার অনুমতি নেই", "err");
      return;
    }
    const pid = tx.pid || tx.wallet;
    const amt = Number(tx.amount) || 0;
    if (!pid || amt <= 0) {
      showToast("উইথড্রয়াল ডেটায় PID বা amount নেই", "err");
      return;
    }
    if (tx.status && tx.status !== "pending") {
      showToast("এই উইথড্রয়াল ইতিমধ্যে " + tx.status + " হয়েছে!", "err");
      return;
    }

    const res = await callAdminApi("withdrawals.approve", { txId: tx.txId, pid, amount: amt });
    if (res && res.ok) {
      showToast(`উইথড্রয়াল সফলভাবে নিশ্চিত করা হয়েছে! ৳${amt}`);
    } else {
      showToast(res?.error || "উইথড্র অনুমোদন ব্যর্থ হয়েছে", "err");
    }
  };

  const handleRejectWithdrawal = async (tx: any) => {
    if (!hasPerm('reject_withdrawals')) {
      showToast("উইথড্র রিজেক্ট করার অনুমতি নেই", "err");
      return;
    }
    const pid = tx.pid || tx.wallet;
    const amt = Number(tx.amount) || 0;
    if (tx.status && tx.status !== "pending") {
      showToast("এই উইথড্রয়াল ইতিমধ্যে " + tx.status + " হয়েছে!", "err");
      return;
    }

    const res = await callAdminApi("withdrawals.reject", { txId: tx.txId, pid, amount: amt });
    if (res && res.ok) {
      showToast("উইথড্রয়াল বাতিল ও ব্যালেন্স রিফান্ড সম্পন্ন হয়েছে");
    } else {
      showToast(res?.error || "উইথড্র বাতিল ব্যর্থ হয়েছে", "err");
    }
  };

  const toggleBlockUser = async (u: any) => {
    if (!hasPerm('block_user')) {
      showToast("ইউজার ব্লক/আনব্লক করার অনুমতি নেই", "err");
      return;
    }
    const res = await callAdminApi("users.toggleBlock", { pid: u.pid });
    if (res && res.ok) {
      showToast(res.status === "blocked" ? "ইউজার ব্লক করা হয়েছে" : "ইউজার আনব্লক করা হয়েছে");
    } else {
      showToast(res?.error || "স্ট্যাটাস পরিবর্তন ব্যর্থ হয়েছে", "err");
    }
  };

  const handleDeleteUser = async (pid: string) => {
    if (!hasPerm('delete_user')) {
      showToast("ইউজার ডিলিট করার অনুমতি নেই", "err");
      return;
    }
    setConfirmDeletePid(null);
    const res = await callAdminApi("users.delete", { pid });
    if (res && res.ok) {
      showToast("ইউজার মুছে ফেলা হয়েছে");
    } else {
      showToast(res?.error || "ইউজার ডিলিট ব্যর্থ হয়েছে", "err");
    }
  };

  const handleSaveSettings = async () => {
    if (!hasPerm('page_gateway_settings')) {
      showToast("গেটওয়ে সেটিংস পরিবর্তনের অনুমতি নেই", "err");
      return;
    }
    const res = isMaster
      ? await callAdminApi("settings.saveGlobal", { settings })
      : await callAdminApi("settings.saveGateways", { gateways: settings.gateways });

    if (res && res.ok) {
      showToast("সেটিংস সফলভাবে সেভ হয়েছে!");
    } else {
      showToast(res?.error || "সেটিংস সেভ করতে সমস্যা", "err");
    }
  };

  const handleCreateTestDeposit = async (method: 'bkash' | 'nagad', amt: number) => {
    if (!hasPerm('create_test_tx')) {
      showToast("টেস্ট ট্রানজেকশন তৈরির অনুমতি নেই", "err");
      return;
    }
    const res = await callAdminApi("test.createTx", {
      kind: "deposit",
      method,
      amount: amt,
      pid: testPid || simPid
    });
    if (res && res.ok) {
      showToast(`সফল! টেস্ট ${method.toUpperCase()} ডিপোজিট (${res.txId}) তৈরি হয়েছে`);
    } else {
      showToast(res?.error || "টেস্ট ডিপোজিট তৈরিতে সমস্যা", "err");
    }
  };

  const handleCreateTestWithdrawal = async (method: 'bkash' | 'nagad', amt: number) => {
    if (!hasPerm('create_test_tx')) {
      showToast("টেস্ট ট্রানজেকশন তৈরির অনুমতি নেই", "err");
      return;
    }
    const res = await callAdminApi("test.createTx", {
      kind: "withdraw",
      method,
      amount: amt,
      pid: testPid || simPid
    });
    if (res && res.ok) {
      showToast(`সফল! টেস্ট ${method.toUpperCase()} উইথড্র (${res.txId}) তৈরি হয়েছে`);
    } else {
      showToast(res?.error || "টেস্ট উইথড্র তৈরিতে সমস্যা", "err");
    }
  };

  const updateGatewayField = (method: string, field: string, value: any) => {
    setSettings((prev: any) => ({
      ...prev,
      gateways: {
        ...prev.gateways,
        [method]: {
          ...prev.gateways[method],
          [field]: value
        }
      }
    }));
  };

  const addReceiverNumber = (method: string) => {
    setSettings((prev: any) => {
      const gw = prev.gateways[method] || { numbers: [] };
      const nums = gw.numbers || [];
      if (nums.length >= 5) {
        showToast("সর্বোচ্চ ৫টি নম্বর যোগ করা যাবে", "err");
        return prev;
      }
      const newNum = { id: "n" + Date.now(), label: "Agent " + (nums.length + 1), number: "01700000000", active: true };
      return {
        ...prev,
        gateways: {
          ...prev.gateways,
          [method]: {
            ...gw,
            numbers: [...nums, newNum]
          }
        }
      };
    });
  };

  const updateReceiverNumber = (method: string, index: number, field: string, value: any) => {
    setSettings((prev: any) => {
      const gw = prev.gateways[method];
      const nums = [...(gw.numbers || [])];
      nums[index] = { ...nums[index], [field]: value };
      return {
        ...prev,
        gateways: {
          ...prev.gateways,
          [method]: {
            ...gw,
            numbers: nums
          }
        }
      };
    });
  };

  const deleteReceiverNumber = (method: string, index: number) => {
    setSettings((prev: any) => {
      const gw = prev.gateways[method];
      const nums = [...(gw.numbers || [])];
      nums.splice(index, 1);
      return {
        ...prev,
        gateways: {
          ...prev.gateways,
          [method]: {
            ...gw,
            numbers: nums
          }
        }
      };
    });
  };

  const handleSimBet = async () => {
    if (simBalance < simBet) {
      showToast("অপর্যাপ্ত ব্যালেন্স!", "err");
      return;
    }
    const newBal = simBalance - simBet;
    await update(ref(db, "users/" + simPid), { balance: newBal, lastAdjusted: Date.now() });
    setSimBalance(newBal);
    setSimPlaying(true);
    setSimMultiplier(1.00);
    setSimCrashed(false);
    setSimWon(null);

    let currentM = 1.00;
    const crashAt = 1.1 + Math.random() * 4.5;
    const timer = setInterval(() => {
      currentM += 0.08;
      if (currentM >= crashAt) {
        clearInterval(timer);
        setSimCrashed(true);
        setSimPlaying(false);
      } else {
        setSimMultiplier(Number(currentM.toFixed(2)));
      }
    }, 200);
  };

  const handleSimCashout = async () => {
    if (!simPlaying) return;
    const payout = Math.round(simBet * simMultiplier);
    const newBal = simBalance + payout;
    await update(ref(db, "users/" + simPid), { balance: newBal, lastAdjusted: Date.now() });
    setSimBalance(newBal);
    setSimWon(payout);
    setSimPlaying(false);
    showToast(`উইনিং ৳${payout} (${simMultiplier}x)!`);
  };

  // =========================================================================
  // LOGIN VIEW (/Pro vs /)
  // =========================================================================
  if (!session || !authToken) {
    const isProRoute = routePath === '/Pro';
    return (
      <div className="min-h-screen bg-[#0a0b0e] text-[#e8eaee] flex items-center justify-center p-4">
        <div
          className={`w-full max-w-sm bg-[#13151a] rounded-2xl p-8 text-center shadow-2xl border ${
            isProRoute ? 'border-[#ffb82e]/40' : 'border-[#23262c]'
          }`}
        >
          <div
            className={`w-16 h-16 mx-auto mb-4 rounded-full flex items-center justify-center text-3xl shadow-lg ${
              isProRoute
                ? 'bg-gradient-to-tr from-[#ffb82e] to-[#e74738] text-black'
                : 'bg-gradient-to-tr from-[#28a909] to-[#0dcc24] text-white'
            }`}
          >
            {isProRoute ? <Crown className="w-8 h-8" /> : <Shield className="w-8 h-8" />}
          </div>

          <div className="flex items-center justify-center gap-2 mb-1">
            <h1 className="text-xl font-extrabold">
              {isProRoute ? 'Super Master Admin' : 'RX Admin Panel'}
            </h1>
            {isProRoute && (
              <span className="px-2 py-0.5 rounded bg-[rgba(255,184,46,0.18)] border border-[#ffb82e]/40 text-[#ffb82e] font-mono text-[10px] font-bold">
                /Pro
              </span>
            )}
          </div>

          <p className="text-xs text-[#8a8e97] mb-6">
            {isProRoute
              ? 'শুধুমাত্র অনুমোদিত Master Admin Login Key দিন'
              : 'আপনার Admin Key অথবা Master Key দিন'}
          </p>

          <form onSubmit={handleLogin}>
            <input
              type="password"
              value={keyInput}
              onChange={e => setKeyInput(e.target.value)}
              placeholder="• • • • • • •"
              autoFocus
              className={`w-full px-4 py-3 rounded-xl bg-[#0e1013] border border-[#23262c] text-center font-bold tracking-widest text-white outline-none mb-4 ${
                isProRoute ? 'focus:border-[#ffb82e]' : 'focus:border-[#28a909]'
              }`}
            />
            <button
              type="submit"
              disabled={loggingIn}
              className={`w-full py-3 rounded-xl font-bold transition flex items-center justify-center gap-2 disabled:opacity-60 ${
                isProRoute
                  ? 'bg-[#ffb82e] hover:bg-[#e09e1e] text-black font-extrabold'
                  : 'bg-[#28a909] hover:bg-[#1f8806] text-white'
              }`}
            >
              <span>{loggingIn ? 'যাচাই হচ্ছে...' : 'লগইন'}</span>
            </button>
          </form>

          {loginError && <p className="text-xs text-[#e5322d] mt-3 font-bold">{loginError}</p>}

          <div className="mt-6 pt-4 border-t border-[#23262c] flex items-center justify-center">
            {isProRoute ? (
              <button
                type="button"
                onClick={() => navigateTo('/')}
                className="text-xs text-[#3ea6ff] hover:underline font-bold flex items-center gap-1"
              >
                <Shield className="w-3.5 h-3.5" /> রেগুলার Admin প্যানেলে ফিরে যান (/)
              </button>
            ) : (
              <button
                type="button"
                onClick={() => navigateTo('/Pro')}
                className="text-xs text-[#ffb82e] hover:underline font-bold flex items-center gap-1"
              >
                <Crown className="w-3.5 h-3.5" /> Super Master Login (/Pro)
              </button>
            )}
          </div>

          <p className="text-[10px] text-[#8a8e97] mt-4 leading-relaxed">
            সার্ভার-সাইড পারমিশন ভেরিফিকেশন ও অ্যাক্টিভিটি অডিট লগ সক্রিয়।
          </p>
        </div>
      </div>
    );
  }

  // =========================================================================
  // SUPER MASTER ADMIN PANEL (/Pro)
  // =========================================================================
  if (routePath === '/Pro' && isMaster) {
    return (
      <>
        <ProMasterPanel
          callAdminApi={callAdminApi}
          connected={connected}
          usersCount={users.length}
          pendingDepositsCount={deposits.length}
          pendingWithdrawalsCount={withdrawals.length}
          settings={settings}
          setSettings={setSettings}
          showToast={showToast}
          copyToClipboard={copyToClipboard}
          onNavigateOperations={() => navigateTo('/')}
          onLogout={handleLogout}
        />
        {toast.show && (
          <div className="fixed bottom-6 left-1/2 -translate-x-1/2 bg-[#13151a] border border-[#23262c] text-white px-5 py-3 rounded-2xl shadow-2xl z-50 flex items-center gap-3 text-sm font-bold animate-bounce">
            {toast.type === 'err' ? (
              <AlertCircle className="w-5 h-5 text-[#e5322d]" />
            ) : (
              <CheckCircle2 className="w-5 h-5 text-[#28a909]" />
            )}
            <span>{toast.text}</span>
          </div>
        )}
      </>
    );
  }

  // =========================================================================
  // REGULAR / OPERATIONS ADMIN PANEL (/) - Strictly RBAC Gated
  // =========================================================================
  const visibleGateways = (['bkash', 'nagad'] as const).filter((m) => canGateway(m));
  const canSaveAnyGatewaySettings =
    visibleGateways.length > 0 && (hasPerm('edit_gateway_numbers') || hasPerm('edit_gateway_urls'));
  const showUserRowActions = hasPerm('edit_balance') || hasPerm('block_user') || hasPerm('delete_user');
  const showTransactionsCard = hasPerm('view_deposits') || hasPerm('view_withdrawals') || hasPerm('view_tx_history');

  return (
    <div className="min-h-screen bg-[#0a0b0e] text-[#e8eaee] p-4 pb-24 max-w-7xl mx-auto font-sans">
      {/* Header */}
      <div className="flex items-center justify-between mb-6 gap-4 flex-wrap">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-gradient-to-tr from-[#28a909] to-[#0dcc24] flex items-center justify-center text-white shadow-lg">
            <TrendingUp className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-lg font-extrabold flex items-center gap-2 flex-wrap">
              RX Admin System
              <span className={`inline-block w-2.5 h-2.5 rounded-full ${connected ? 'bg-[#28a909]' : 'bg-[#e5322d]'}`} title={connected ? "Connected" : "Disconnected"}></span>
              <span
                className={`px-2 py-0.5 rounded-md text-[10px] font-bold flex items-center gap-1 ${
                  isMaster
                    ? 'bg-[rgba(255,184,46,0.16)] border border-[#ffb82e]/40 text-[#ffb82e]'
                    : 'bg-[rgba(62,166,255,0.14)] border border-[#3ea6ff]/30 text-[#3ea6ff]'
                }`}
              >
                {isMaster ? <Crown className="w-3 h-3" /> : <Shield className="w-3 h-3" />}
                {session.adminName}
              </span>
            </h1>
            <span className="text-xs text-[#8a8e97]">Firebase Realtime DB · nagad-17cbb</span>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {hasPerm('page_dashboard') && (
            <button onClick={() => setTab("admin")} className={`px-3 py-2 rounded-xl text-xs font-bold transition ${tab === 'admin' ? 'bg-[#28a909] text-white' : 'bg-[#1a1d23] text-[#8a8e97]'}`}>
              Admin Panel
            </button>
          )}
          {hasPerm('page_gateway_settings') && (
            <button onClick={() => setTab("settings")} className={`px-3 py-2 rounded-xl text-xs font-bold transition ${tab === 'settings' ? 'bg-[#28a909] text-white' : 'bg-[#1a1d23] text-[#8a8e97]'}`}>
              Gateway Settings
            </button>
          )}
          {hasPerm('page_simulator') && (
            <button onClick={() => setTab("simulator")} className={`px-3 py-2 rounded-xl text-xs font-bold transition ${tab === 'simulator' ? 'bg-[#28a909] text-white' : 'bg-[#1a1d23] text-[#8a8e97]'}`}>
              Aviator Simulator
            </button>
          )}
          {hasPerm('page_docs') && (
            <button onClick={() => setTab("docs")} className={`px-3 py-2 rounded-xl text-xs font-bold transition ${tab === 'docs' ? 'bg-[#28a909] text-white' : 'bg-[#1a1d23] text-[#8a8e97]'}`}>
              Gateways & Extension
            </button>
          )}
          {isMaster && (
            <button
              onClick={() => navigateTo('/Pro')}
              className="px-3 py-2 rounded-xl bg-[rgba(255,184,46,0.16)] hover:bg-[rgba(255,184,46,0.28)] border border-[#ffb82e]/40 text-[#ffb82e] text-xs font-extrabold flex items-center gap-1.5 transition"
            >
              <Crown className="w-3.5 h-3.5" /> Master Panel (/Pro)
            </button>
          )}
          <button onClick={handleLogout} className="px-3 py-2 rounded-xl bg-[#1a1d23] border border-[#23262c] text-[#8a8e97] hover:text-[#e5322d] hover:border-[#e5322d] text-xs font-bold flex items-center gap-1.5 transition">
            <LogOut className="w-4 h-4" /> লগআউট
          </button>
        </div>
      </div>

      {/* Empty Permissions State */}
      {allowedTabs.length === 0 ? (
        <div className="bg-[#13151a] border border-[#23262c] rounded-2xl p-10 text-center max-w-lg mx-auto mt-12 space-y-3">
          <Lock className="w-10 h-10 text-[#ffb82e] mx-auto" />
          <h2 className="text-base font-extrabold text-white">কোনো পেজ অ্যাক্সেস নির্ধারিত নেই</h2>
          <p className="text-xs text-[#8a8e97]">
            আপনার অ্যাকাউন্টে বর্তমানে কোনো পেজ বা ফিচারের অনুমতি সক্রিয় নেই। অনুগ্রহ করে Master Admin এর সাথে যোগাযোগ করুন।
          </p>
        </div>
      ) : (
        <>
          {/* Stats row */}
          {hasPerm('view_stats') && (
            <div className="grid grid-cols-2 md:grid-cols-6 gap-3 mb-6">
              <div className="bg-[#13151a] border border-[#23262c] rounded-2xl p-4">
                <div className="w-8 h-8 rounded-lg bg-[rgba(40,169,9,0.12)] text-[#28a909] flex items-center justify-center mb-2"><Users className="w-4 h-4" /></div>
                <span className="text-[10px] uppercase font-bold text-[#8a8e97] block">মোট ইউজার</span>
                <b className="text-xl font-extrabold">{totalUsers}</b>
              </div>
              <div className="bg-[#13151a] border border-[#23262c] rounded-2xl p-4">
                <div className="w-8 h-8 rounded-lg bg-[rgba(62,166,255,0.12)] text-[#3ea6ff] flex items-center justify-center mb-2"><Wallet className="w-4 h-4" /></div>
                <span className="text-[10px] uppercase font-bold text-[#8a8e97] block">মোট ব্যালেন্স</span>
                <b className="text-xl font-extrabold">৳{totalBalance.toLocaleString()}</b>
              </div>
              <div className="bg-[#13151a] border border-[#23262c] rounded-2xl p-4">
                <div className="w-8 h-8 rounded-lg bg-[rgba(255,184,46,0.12)] text-[#ffb82e] flex items-center justify-center mb-2"><TrendingUp className="w-4 h-4" /></div>
                <span className="text-[10px] uppercase font-bold text-[#8a8e97] block">মোট ডিপোজিট</span>
                <b className="text-xl font-extrabold">৳{totalDeposit.toLocaleString()}</b>
              </div>
              <div className="bg-[#13151a] border border-[#23262c] rounded-2xl p-4">
                <div className="w-8 h-8 rounded-lg bg-[rgba(229,50,45,0.12)] text-[#e5322d] flex items-center justify-center mb-2"><Clock className="w-4 h-4" /></div>
                <span className="text-[10px] uppercase font-bold text-[#8a8e97] block">২৪ঘ অ্যাক্টিভ</span>
                <b className="text-xl font-extrabold">{active24h}</b>
              </div>
              <div className="bg-[#13151a] border border-[#23262c] rounded-2xl p-4">
                <div className="w-8 h-8 rounded-lg bg-[rgba(62,166,255,0.12)] text-[#3ea6ff] flex items-center justify-center mb-2"><Plane className="w-4 h-4" /></div>
                <span className="text-[10px] uppercase font-bold text-[#8a8e97] block">লাইভ রাউন্ড</span>
                <b className="text-xl font-extrabold">{liveCount}</b>
              </div>
              <div className="bg-[#13151a] border border-[#23262c] rounded-2xl p-4">
                <div className="w-8 h-8 rounded-lg bg-[rgba(255,184,46,0.12)] text-[#ffb82e] flex items-center justify-center mb-2"><Receipt className="w-4 h-4" /></div>
                <span className="text-[10px] uppercase font-bold text-[#8a8e97] block">পেন্ডিং ডিপোজিট</span>
                <b className="text-xl font-extrabold">{deposits.length}</b>
              </div>
            </div>
          )}

          {/* TAB: ADMIN PANEL */}
          {tab === 'admin' && hasPerm('page_dashboard') && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {(hasPerm('view_users') || hasPerm('edit_balance')) && (
                  <div className={`${(showTransactionsCard || hasPerm('view_messages')) ? 'lg:col-span-2' : 'lg:col-span-3'} space-y-6`}>
                    {hasPerm('view_users') && (
                      <div className="bg-[#13151a] border border-[#23262c] rounded-2xl p-5">
                        <h3 className="text-sm font-bold flex items-center gap-2 mb-4"><Users className="w-4 h-4 text-[#28a909]" /> ইউজার ম্যানেজমেন্ট</h3>

                        <div className="flex gap-2 mb-4">
                          <input
                            type="search"
                            value={searchQuery}
                            onChange={e => setSearchQuery(e.target.value)}
                            placeholder="🔍 Player ID দিয়ে খুঁজুন..."
                            className="flex-1 bg-[#0e1013] border border-[#23262c] rounded-xl px-4 py-2 text-sm text-white focus:border-[#28a909] outline-none"
                          />
                        </div>

                        {hasPerm('create_user') && (
                          <>
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-2 p-3 bg-[#1a1d23] border border-dashed border-[#23262c] rounded-xl mb-4">
                              <input
                                type="text"
                                value={newPid}
                                onChange={e => setNewPid(e.target.value)}
                                placeholder="নতুন Player ID"
                                className="bg-[#0e1013] border border-[#23262c] rounded-lg px-3 py-2 text-xs text-white"
                              />
                              <input
                                type="number"
                                value={newBal}
                                onChange={e => setNewBal(e.target.value)}
                                placeholder="প্রাথমিক ব্যালেন্স ৳"
                                className="bg-[#0e1013] border border-[#23262c] rounded-lg px-3 py-2 text-xs text-white"
                              />
                              <button onClick={handleCreateUser} className="bg-[#28a909] hover:bg-[#1f8806] text-white rounded-lg text-xs font-bold py-2 flex items-center justify-center gap-1.5 transition">
                                <Plus className="w-3.5 h-3.5" /> তৈরি করুন
                              </button>
                            </div>
                            {userMsg.text && <p className={`text-xs font-bold mb-3 ${userMsg.type === 'err' ? 'text-[#e5322d]' : 'text-[#28a909]'}`}>{userMsg.text}</p>}
                          </>
                        )}

                        <div className="overflow-x-auto max-h-[350px] overflow-y-auto rounded-xl border border-[#23262c]">
                          <table className="w-full text-left text-xs">
                            <thead className="bg-[#1a1d23] text-[#8a8e97] uppercase font-bold sticky top-0">
                              <tr>
                                <th className="p-3">Player ID</th>
                                <th className="p-3">ব্যালেন্স</th>
                                <th className="p-3">ডিপোজিট</th>
                                <th className="p-3">স্ট্যাটাস</th>
                                {showUserRowActions && <th className="p-3 text-right">অ্যাকশন</th>}
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#23262c]">
                              {users.filter(u => u.pid.toLowerCase().includes(searchQuery.toLowerCase())).map(u => (
                                <tr key={u.pid} className="hover:bg-[#1a1d23]/50">
                                  <td className="p-3 font-mono font-bold text-[#3ea6ff] flex items-center gap-2">
                                    {u.pid}
                                    {u.status === 'blocked' && <span className="text-[9px] bg-[rgba(229,50,45,0.15)] text-[#e5322d] px-1.5 py-0.5 rounded">ব্লকড</span>}
                                  </td>
                                  <td className="p-3 font-bold text-[#28a909]">৳{u.balance.toLocaleString()}</td>
                                  <td className="p-3 text-[#8a8e97]">৳{u.total_deposit.toLocaleString()}</td>
                                  <td className="p-3">
                                    <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold ${u.status === 'blocked' ? 'bg-[rgba(229,50,45,0.15)] text-[#e5322d]' : 'bg-[rgba(40,169,9,0.15)] text-[#28a909]'}`}>
                                      {u.status || 'active'}
                                    </span>
                                  </td>
                                  {showUserRowActions && (
                                    <td className="p-3 text-right space-x-1">
                                      {hasPerm('edit_balance') && (
                                        <button onClick={() => setTargetPid(u.pid)} title="ব্যালেন্স এডিট" className="p-1.5 bg-[#1a1d23] hover:bg-[#23262c] rounded text-[#8a8e97] hover:text-white"><Sliders className="w-3.5 h-3.5" /></button>
                                      )}
                                      {hasPerm('block_user') && (
                                        <button onClick={() => toggleBlockUser(u)} title={u.status === 'blocked' ? "আনব্লক" : "ব্লক"} className="p-1.5 bg-[#1a1d23] hover:bg-[#23262c] rounded text-[#8a8e97] hover:text-[#ffb82e]">
                                          {u.status === 'blocked' ? <Unlock className="w-3.5 h-3.5" /> : <Ban className="w-3.5 h-3.5" />}
                                        </button>
                                      )}
                                      {hasPerm('delete_user') && (
                                        confirmDeletePid === u.pid ? (
                                          <span className="inline-flex items-center gap-1 ml-1">
                                            <button onClick={() => handleDeleteUser(u.pid)} className="px-2 py-1 bg-[#e5322d] text-white rounded text-[10px] font-bold">নিশ্চিত</button>
                                            <button onClick={() => setConfirmDeletePid(null)} className="px-1.5 py-1 bg-[#1a1d23] text-[#8a8e97] rounded text-[10px]">না</button>
                                          </span>
                                        ) : (
                                          <button onClick={() => setConfirmDeletePid(u.pid)} title="ডিলিট" className="p-1.5 bg-[#1a1d23] hover:bg-[#23262c] rounded text-[#8a8e97] hover:text-[#e5322d]"><Trash2 className="w-3.5 h-3.5" /></button>
                                        )
                                      )}
                                    </td>
                                  )}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}

                    {hasPerm('edit_balance') && (
                      <div className="bg-[#13151a] border border-[#23262c] rounded-2xl p-5">
                        <h3 className="text-sm font-bold flex items-center gap-2 mb-4"><Wallet className="w-4 h-4 text-[#3ea6ff]" /> ব্যালেন্স অ্যাড / কমানো</h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-3">
                          <div>
                            <label className="text-[10px] uppercase font-bold text-[#8a8e97] block mb-1">Player ID</label>
                            <input
                              type="text"
                              value={targetPid}
                              onChange={e => setTargetPid(e.target.value)}
                              placeholder="12345678"
                              className="w-full bg-[#0e1013] border border-[#23262c] rounded-xl px-4 py-2.5 text-sm text-white outline-none focus:border-[#28a909]"
                            />
                          </div>
                          <div>
                            <label className="text-[10px] uppercase font-bold text-[#8a8e97] block mb-1">পরিমাণ (৳) — ঋণাত্মক দিলে কমবে</label>
                            <input
                              type="number"
                              value={balanceAmount}
                              onChange={e => setBalanceAmount(e.target.value)}
                              placeholder="500"
                              className="w-full bg-[#0e1013] border border-[#23262c] rounded-xl px-4 py-2.5 text-sm text-white outline-none focus:border-[#28a909]"
                            />
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-2 mb-4">
                          <button onClick={() => setBalanceAmount("100")} className="px-3 py-1.5 bg-[#1a1d23] border border-[#23262c] hover:border-[#28a909] rounded-lg text-xs font-bold">+100</button>
                          <button onClick={() => setBalanceAmount("500")} className="px-3 py-1.5 bg-[#1a1d23] border border-[#23262c] hover:border-[#28a909] rounded-lg text-xs font-bold">+500</button>
                          <button onClick={() => setBalanceAmount("1000")} className="px-3 py-1.5 bg-[#1a1d23] border border-[#23262c] hover:border-[#28a909] rounded-lg text-xs font-bold">+1,000</button>
                          <button onClick={() => setBalanceAmount("5000")} className="px-3 py-1.5 bg-[#1a1d23] border border-[#23262c] hover:border-[#28a909] rounded-lg text-xs font-bold">+5,000</button>
                          <button onClick={() => setBalanceAmount("-500")} className="px-3 py-1.5 bg-[#1a1d23] border border-[#23262c] hover:border-[#e5322d] rounded-lg text-xs font-bold text-[#e5322d]">-500</button>
                        </div>
                        <button onClick={handleApplyBalance} className="w-full py-3 bg-[#28a909] hover:bg-[#1f8806] text-white font-bold rounded-xl transition flex items-center justify-center gap-2">
                          <Check className="w-4 h-4" /> প্রয়োগ করুন
                        </button>
                        {balanceMsg.text && <p className={`text-xs font-bold mt-2 ${balanceMsg.type === 'err' ? 'text-[#e5322d]' : 'text-[#28a909]'}`}>{balanceMsg.text}</p>}
                      </div>
                    )}
                  </div>
                )}

                {(showTransactionsCard || hasPerm('view_messages')) && (
                  <div className={`${(hasPerm('view_users') || hasPerm('edit_balance')) ? '' : 'lg:col-span-3'} space-y-6`}>
                    {showTransactionsCard && (
                      <div className="bg-[#13151a] border border-[#23262c] rounded-2xl p-5">
                        <div className="flex items-center justify-between pb-3 mb-3 border-b border-[#23262c] gap-2 flex-wrap">
                          <h3 className="text-sm font-bold flex items-center gap-2"><Receipt className="w-4 h-4 text-[#ffb82e]" /> লেনদেন ব্যবস্থাপনা</h3>
                          <div className="flex gap-1 bg-[#0e1013] p-1 rounded-xl border border-[#23262c] text-[11px]">
                            {hasPerm('view_deposits') && (
                              <button
                                onClick={() => setTxSubTab('deposits')}
                                className={`px-2.5 py-1 rounded-lg font-bold transition flex items-center gap-1.5 ${txSubTab === 'deposits' ? 'bg-[#28a909] text-white shadow' : 'text-[#8a8e97] hover:text-white'}`}
                              >
                                ডিপোজিট <span className="px-1.5 py-0.2 bg-black/40 rounded-full text-[9px]">{deposits.length}</span>
                              </button>
                            )}
                            {hasPerm('view_withdrawals') && (
                              <button
                                onClick={() => setTxSubTab('withdrawals')}
                                className={`px-2.5 py-1 rounded-lg font-bold transition flex items-center gap-1.5 ${txSubTab === 'withdrawals' ? 'bg-[#ffb82e] text-black shadow' : 'text-[#8a8e97] hover:text-white'}`}
                              >
                                উইথড্র <span className="px-1.5 py-0.2 bg-black/40 rounded-full text-[9px]">{withdrawals.length}</span>
                              </button>
                            )}
                            {hasPerm('view_tx_history') && (
                              <button
                                onClick={() => setTxSubTab('history')}
                                className={`px-2.5 py-1 rounded-lg font-bold transition ${txSubTab === 'history' ? 'bg-[#3ea6ff] text-white shadow' : 'text-[#8a8e97] hover:text-white'}`}
                              >
                                হিস্ট্রি
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Deposits Tab */}
                        {txSubTab === 'deposits' && hasPerm('view_deposits') && (
                          <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
                            {deposits.length === 0 ? (
                              <div className="text-center py-8 text-[#8a8e97] text-xs">কোনো পেন্ডিং ডিপোজিট নেই</div>
                            ) : (
                              deposits.map(d => (
                                <div key={d.txId} className="bg-[#0e1013] border border-[#23262c] rounded-xl p-3.5 space-y-2">
                                  <div className="flex items-center justify-between text-xs">
                                    <span className="font-mono font-bold text-[#3ea6ff]">{d.trxId || d.txId}</span>
                                    <span className="px-2 py-0.5 rounded bg-[rgba(255,184,46,0.15)] text-[#ffb82e] font-bold uppercase text-[9px]">{d.method || 'bkash'}</span>
                                  </div>
                                  <div className="text-xs text-[#8a8e97] space-y-1">
                                    <p>PID: <strong className="text-white font-mono">{d.pid || d.wallet || '—'}</strong></p>
                                    <p>পরিমাণ: <strong className="text-[#28a909] text-sm font-extrabold">৳{Number(d.amount || 0).toLocaleString()}</strong></p>
                                    <p className="text-[10px] text-[#6b7280]">{d.timestamp || d.ts ? new Date(d.timestamp || d.ts).toLocaleString() : ''}</p>
                                  </div>
                                  {(hasPerm('approve_deposits') || hasPerm('reject_deposits')) && (
                                    <div className="flex gap-2 pt-1">
                                      {hasPerm('approve_deposits') && (
                                        <button onClick={() => handleApproveDeposit(d)} className="flex-1 py-1.5 bg-[#28a909] hover:bg-[#1f8806] text-white rounded-lg text-xs font-bold flex items-center justify-center gap-1 transition">
                                          <Check className="w-3.5 h-3.5" /> কনফার্ম (ক্রেডিট)
                                        </button>
                                      )}
                                      {hasPerm('reject_deposits') && (
                                        <button onClick={() => handleRejectDeposit(d.txId)} className="flex-1 py-1.5 bg-[#e5322d] hover:bg-[#c22a25] text-white rounded-lg text-xs font-bold flex items-center justify-center gap-1 transition">
                                          <Ban className="w-3.5 h-3.5" /> রিজেক্ট
                                        </button>
                                      )}
                                    </div>
                                  )}
                                </div>
                              ))
                            )}
                          </div>
                        )}

                        {/* Withdrawals Tab */}
                        {txSubTab === 'withdrawals' && hasPerm('view_withdrawals') && (
                          <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
                            {withdrawals.length === 0 ? (
                              <div className="text-center py-8 text-[#8a8e97] text-xs">কোনো পেন্ডিং উইথড্রয়াল নেই</div>
                            ) : (
                              withdrawals.map(w => (
                                <div key={w.txId} className="bg-[#0e1013] border border-[#23262c] rounded-xl p-3.5 space-y-2">
                                  <div className="flex items-center justify-between text-xs">
                                    <span className="font-mono font-bold text-[#ffb82e]">{w.txId}</span>
                                    <span className="px-2 py-0.5 rounded bg-[rgba(255,184,46,0.15)] text-[#ffb82e] font-bold uppercase text-[9px]">{w.method || 'bkash'}</span>
                                  </div>
                                  <div className="text-xs text-[#8a8e97] space-y-1">
                                    <p>PID: <strong className="text-white font-mono">{w.pid || '—'}</strong></p>
                                    <p>নম্বর / ওয়ালেট: <strong className="text-white font-mono">{w.wallet || '—'}</strong></p>
                                    <p>পরিমাণ: <strong className="text-[#e5322d] text-sm font-extrabold">৳{Number(w.amount || 0).toLocaleString()}</strong></p>
                                    <p className="text-[10px] text-[#6b7280]">{w.timestamp || w.ts ? new Date(w.timestamp || w.ts).toLocaleString() : ''}</p>
                                  </div>
                                  {(hasPerm('approve_withdrawals') || hasPerm('reject_withdrawals')) && (
                                    <div className="flex gap-2 pt-1">
                                      {hasPerm('approve_withdrawals') && (
                                        <button onClick={() => handleApproveWithdrawal(w)} className="flex-1 py-1.5 bg-[#28a909] hover:bg-[#1f8806] text-white rounded-lg text-xs font-bold flex items-center justify-center gap-1 transition">
                                          <Check className="w-3.5 h-3.5" /> কনফার্ম (পেইড)
                                        </button>
                                      )}
                                      {hasPerm('reject_withdrawals') && (
                                        <button onClick={() => handleRejectWithdrawal(w)} className="flex-1 py-1.5 bg-[#e5322d] hover:bg-[#c22a25] text-white rounded-lg text-xs font-bold flex items-center justify-center gap-1 transition">
                                          <Ban className="w-3.5 h-3.5" /> রিজেক্ট ও রিফান্ড
                                        </button>
                                      )}
                                    </div>
                                  )}
                                </div>
                              ))
                            )}
                          </div>
                        )}

                        {/* History Tab */}
                        {txSubTab === 'history' && hasPerm('view_tx_history') && (
                          <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
                            {allTransactions.length === 0 ? (
                              <div className="text-center py-8 text-[#8a8e97] text-xs">কোনো লেনদেন রেকর্ড নেই</div>
                            ) : (
                              allTransactions.slice(0, 40).map(t => {
                                const isConfirmed = t.status === 'confirmed' || t.status === 'approved';
                                const isRejected = t.status === 'rejected';
                                const isWithdraw = t.type === 'withdraw' || t.type === 'withdrawal';
                                return (
                                  <div key={t.txId} className="bg-[#0e1013] border border-[#23262c] rounded-xl p-2.5 flex items-center justify-between text-xs">
                                    <div className="space-y-0.5">
                                      <div className="flex items-center gap-2">
                                        <span className="font-mono font-bold text-white text-[11px]">{t.trxId || t.txId}</span>
                                        <span className={`px-1.5 py-0.2 rounded text-[9px] font-bold uppercase ${isWithdraw ? 'bg-red-500/20 text-red-400' : 'bg-emerald-500/20 text-emerald-400'}`}>
                                          {isWithdraw ? 'Withdraw' : 'Deposit'}
                                        </span>
                                      </div>
                                      <p className="text-[10px] text-[#8a8e97]">
                                        PID: <span className="font-mono text-white">{t.pid || t.wallet || '—'}</span>
                                        {t.timestamp && ` • ${new Date(t.timestamp).toLocaleDateString()}`}
                                      </p>
                                    </div>
                                    <div className="text-right space-y-1">
                                      <div className={`font-extrabold text-xs ${isWithdraw ? 'text-[#e5322d]' : 'text-[#28a909]'}`}>
                                        {isWithdraw ? '-' : '+'}৳{Number(t.amount || 0).toLocaleString()}
                                      </div>
                                      <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase inline-block ${
                                        isConfirmed ? 'bg-[rgba(40,169,9,0.15)] text-[#28a909]' :
                                        isRejected ? 'bg-[rgba(229,50,45,0.15)] text-[#e5322d]' :
                                        'bg-[rgba(255,184,46,0.15)] text-[#ffb82e]'
                                      }`}>
                                        {t.status || 'pending'}
                                      </span>
                                    </div>
                                  </div>
                                );
                              })
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {hasPerm('view_messages') && (
                      <div className="bg-[#13151a] border border-[#23262c] rounded-2xl p-5">
                        <h3 className="text-sm font-bold flex items-center gap-2 mb-4"><Mail className="w-4 h-4 text-[#3ea6ff]" /> মেসেজ লগ ({messages.length})</h3>
                        <div className="space-y-2.5 max-h-[250px] overflow-y-auto text-xs">
                          {messages.length === 0 ? (
                            <div className="text-center py-6 text-[#8a8e97]">কোনো মেসেজ নেই</div>
                          ) : (
                            messages.slice(0, 30).map((m: any, i: number) => (
                              <div key={i} className="bg-[#0e1013] border border-[#23262c] rounded-xl p-3">
                                <div className="flex justify-between text-[#8a8e97] text-[10px] mb-1">
                                  <span className="font-mono text-[#3ea6ff]">{m.pid || m.from || "system"}</span>
                                  <span>{m.timestamp ? new Date(m.timestamp).toLocaleTimeString() : ""}</span>
                                </div>
                                <p className="text-[#e8eaee] leading-relaxed">{m.text || m.message || JSON.stringify(m)}</p>
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB: GATEWAY SETTINGS */}
          {tab === 'settings' && hasPerm('page_gateway_settings') && (
            <div className="space-y-6 max-w-4xl mx-auto">
              <div className="flex items-center justify-between flex-wrap gap-3">
                <div>
                  <h2 className="text-xl font-extrabold flex items-center gap-2">
                    <Settings className="w-6 h-6 text-[#28a909]" /> Payment Gateway Settings
                  </h2>
                  {!isMaster && (
                    <p className="text-xs text-[#8a8e97] mt-0.5">
                      শুধুমাত্র আপনার অনুমোদিত গেটওয়ে এবং পারমিশনকৃত সেটিংস প্রদর্শিত হচ্ছে
                    </p>
                  )}
                </div>
                {canSaveAnyGatewaySettings && (
                  <button onClick={handleSaveSettings} className="px-5 py-2.5 bg-[#28a909] hover:bg-[#1f8806] text-white font-extrabold rounded-xl text-sm transition flex items-center gap-2 shadow-lg">
                    <Check className="w-4 h-4" /> সমস্ত সেটিংস সেভ করুন
                  </button>
                )}
              </div>

              {visibleGateways.length === 0 || (!hasPerm('edit_gateway_numbers') && !hasPerm('edit_gateway_urls')) ? (
                <div className="bg-[#13151a] border border-[#23262c] rounded-2xl p-8 text-center text-xs text-[#8a8e97]">
                  এই মুহূর্তে আপনার অ্যাকাউন্টে কোনো গেটওয়ে সম্পাদনার অনুমতি নেই।
                </div>
              ) : (
                visibleGateways.map(method => {
                  const gw = settings.gateways?.[method] || { enabled: true, url: "", logo_url: "", instructions: "", pick_mode: "random", numbers: [] };
                  const isBkash = method === 'bkash';
                  return (
                    <div key={method} className="bg-[#13151a] border border-[#23262c] rounded-2xl p-6 space-y-4">
                      <div className="flex items-center justify-between pb-3 border-b border-[#23262c]">
                        <div className="flex items-center gap-3">
                          <div className={`w-10 h-10 rounded-xl flex items-center justify-center font-bold text-white ${isBkash ? 'bg-[#b30068]' : 'bg-[#e74738]'}`}>
                            {isBkash ? 'bK' : 'NG'}
                          </div>
                          <div>
                            <h3 className="font-extrabold text-base capitalize">{method} Gateway</h3>
                            <span className="text-xs text-[#8a8e97]">Manage receiver numbers, URLs & instructions</span>
                          </div>
                        </div>
                        {hasPerm('edit_gateway_urls') && (
                          <label className="flex items-center gap-2 cursor-pointer">
                            <span className="text-xs font-bold text-[#8a8e97]">{gw.enabled ? 'চালু' : 'বন্ধ'}</span>
                            <input
                              type="checkbox"
                              checked={gw.enabled !== false}
                              onChange={e => updateGatewayField(method, 'enabled', e.target.checked)}
                              className="w-5 h-5 accent-[#28a909]"
                            />
                          </label>
                        )}
                      </div>

                      {hasPerm('edit_gateway_urls') && (
                        <>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                              <label className="text-[10px] uppercase font-bold text-[#8a8e97] block mb-1">গেটওয়ে URL</label>
                              <input
                                type="url"
                                value={gw.url || ""}
                                onChange={e => updateGatewayField(method, 'url', e.target.value)}
                                placeholder={`https://${method}-paybd.netlify.app/`}
                                className="w-full bg-[#0e1013] border border-[#23262c] rounded-xl px-4 py-2.5 text-xs text-white outline-none focus:border-[#28a909]"
                              />
                            </div>
                            <div>
                              <label className="text-[10px] uppercase font-bold text-[#8a8e97] block mb-1">ওয়ালেট লোগো URL</label>
                              <input
                                type="url"
                                value={gw.logo_url || ""}
                                onChange={e => updateGatewayField(method, 'logo_url', e.target.value)}
                                placeholder="https://example.com/logo.png"
                                className="w-full bg-[#0e1013] border border-[#23262c] rounded-xl px-4 py-2.5 text-xs text-white outline-none focus:border-[#28a909]"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="text-[10px] uppercase font-bold text-[#8a8e97] block mb-1">ডিপোজিট ইন্সট্রাকশন / নির্দেশাবলী</label>
                            <textarea
                              value={gw.instructions || ""}
                              onChange={e => updateGatewayField(method, 'instructions', e.target.value)}
                              placeholder="১) নিচের নম্বরে Send Money করুন..."
                              className="w-full bg-[#0e1013] border border-[#23262c] rounded-xl px-4 py-2.5 text-xs text-white outline-none focus:border-[#28a909] h-20"
                            />
                          </div>
                        </>
                      )}

                      {hasPerm('edit_gateway_numbers') && (
                        <>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                              <label className="text-[10px] uppercase font-bold text-[#8a8e97] block mb-1">নম্বর সিলেকশন মোড</label>
                              <select
                                value={gw.pick_mode || 'random'}
                                onChange={e => updateGatewayField(method, 'pick_mode', e.target.value)}
                                className="w-full bg-[#0e1013] border border-[#23262c] rounded-xl px-4 py-2.5 text-xs text-white outline-none focus:border-[#28a909]"
                              >
                                <option value="random">🎲 Random (প্রতিবার এলোমেলো)</option>
                                <option value="round_robin">🔄 Round Robin (পর্যায়ক্রমে rotation)</option>
                                <option value="fixed">📌 Fixed (একটি নির্দিষ্ট নম্বর)</option>
                              </select>
                            </div>
                            {gw.pick_mode === 'fixed' && (
                              <div>
                                <label className="text-[10px] uppercase font-bold text-[#8a8e97] block mb-1">Active Number (Fixed মোড)</label>
                                <select
                                  value={gw.active_number || ""}
                                  onChange={e => updateGatewayField(method, 'active_number', e.target.value)}
                                  className="w-full bg-[#0e1013] border border-[#23262c] rounded-xl px-4 py-2.5 text-xs text-white outline-none focus:border-[#28a909]"
                                >
                                  <option value="">— নম্বর নির্বাচন করুন —</option>
                                  {(gw.numbers || []).map((n: any) => (
                                    <option key={n.id} value={n.id}>{n.label || 'Agent'} — {n.number}</option>
                                  ))}
                                </select>
                              </div>
                            )}
                          </div>

                          <div className="space-y-3 pt-2">
                            <div className="flex items-center justify-between">
                              <label className="text-[10px] uppercase font-bold text-[#8a8e97]">রিসিভার নম্বরসমূহ (৩–৫টি recommended)</label>
                              <button onClick={() => addReceiverNumber(method)} className="px-3 py-1.5 bg-[#1a1d23] hover:bg-[#23262c] text-[#28a909] border border-[#23262c] rounded-lg text-xs font-bold flex items-center gap-1">
                                <Plus className="w-3.5 h-3.5" /> নম্বর যোগ করুন
                              </button>
                            </div>

                            <div className="space-y-2">
                              {(!gw.numbers || gw.numbers.length === 0) ? (
                                <div className="text-xs text-[#8a8e97] p-4 bg-[#0e1013] border border-[#23262c] rounded-xl text-center">কোনো নম্বর যোগ করা হয়নি। উপরে নম্বর যোগ করুন।</div>
                              ) : (
                                gw.numbers.map((n: any, idx: number) => (
                                  <div key={n.id || idx} className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center bg-[#0e1013] border border-[#23262c] rounded-xl p-3">
                                    <div className="md:col-span-3">
                                      <input
                                        type="text"
                                        value={n.label || ""}
                                        onChange={e => updateReceiverNumber(method, idx, 'label', e.target.value)}
                                        placeholder="লেবেল (যেমন Agent 1)"
                                        className="w-full bg-[#1a1d23] border border-[#23262c] rounded-lg px-3 py-1.5 text-xs text-white"
                                      />
                                    </div>
                                    <div className="md:col-span-5">
                                      <input
                                        type="text"
                                        value={n.number || ""}
                                        onChange={e => updateReceiverNumber(method, idx, 'number', e.target.value)}
                                        placeholder="01700000000"
                                        className="w-full bg-[#1a1d23] border border-[#23262c] rounded-lg px-3 py-1.5 text-xs text-white font-mono font-bold text-[#3ea6ff]"
                                      />
                                    </div>
                                    <div className="md:col-span-3 flex items-center justify-between md:justify-end gap-3">
                                      <label className="flex items-center gap-1.5 cursor-pointer text-xs text-[#8a8e97]">
                                        <span>Active</span>
                                        <input
                                          type="checkbox"
                                          checked={n.active !== false}
                                          onChange={e => updateReceiverNumber(method, idx, 'active', e.target.checked)}
                                          className="w-4 h-4 accent-[#28a909]"
                                        />
                                      </label>
                                      <button onClick={() => deleteReceiverNumber(method, idx)} className="p-1.5 bg-[#1a1d23] hover:bg-[rgba(229,50,45,0.2)] text-[#e5322d] rounded-lg transition" title="Delete">
                                        <Trash2 className="w-4 h-4" />
                                      </button>
                                    </div>
                                  </div>
                                ))
                              )}
                            </div>
                          </div>
                        </>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* TAB: AVIATOR SIMULATOR */}
          {tab === 'simulator' && hasPerm('page_simulator') && (
            <div className="bg-[#13151a] border border-[#23262c] rounded-2xl p-6 max-w-2xl mx-auto space-y-6">
              <div className="text-center space-y-2">
                <h2 className="text-xl font-extrabold flex items-center justify-center gap-2">
                  <Plane className="w-6 h-6 text-[#28a909]" /> Aviator & Extension Simulator
                </h2>
                <p className="text-xs text-[#8a8e97]">আপনার ইউজার ID ({simPid}) দিয়ে রিয়েলটাইম ব্যালেন্স সিঙ্ক এবং ডিপোজিট গেটওয়ে পরীক্ষা করুন।</p>
              </div>

              <div className="bg-[#0e1013] border border-[#23262c] rounded-2xl p-6 text-center space-y-4">
                <span className="text-xs text-[#8a8e97] uppercase font-bold">রিয়েলটাইম ব্যালেন্স (Firebase RTDB)</span>
                <div className="text-4xl font-extrabold text-[#28a909]">৳{simBalance.toLocaleString()}</div>
                <div className="flex justify-center gap-3 flex-wrap">
                  {canGateway('bkash') && (
                    <button onClick={() => {
                      const amount = 1000;
                      window.location.href = `/bkash?amount=${amount}&rx_pid=${simPid}`;
                    }} className="px-4 py-2.5 rounded-xl bg-[#b30068] hover:bg-[#900052] text-white text-xs font-bold flex items-center gap-2 transition">
                      <span>bKash ৳1,000 ডিপোজিট</span>
                    </button>
                  )}
                  {canGateway('nagad') && (
                    <button onClick={() => {
                      const amount = 500;
                      window.location.href = `/nagad?amount=${amount}&rx_pid=${simPid}`;
                    }} className="px-4 py-2.5 rounded-xl bg-[#e74738] hover:bg-[#c2372a] text-white text-xs font-bold flex items-center gap-2 transition">
                      <span>Nagad ৳500 ডিপোজিট</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="bg-[#000] border border-[#23262c] rounded-2xl p-6 text-center relative overflow-hidden space-y-6 min-h-[280px] flex flex-col justify-center items-center">
                <div className="absolute top-4 left-4 text-xs font-bold text-[#8a8e97]">DEMO AVIATOR ROUND</div>
                {simPlaying && (
                  <div className="text-6xl font-black text-white animate-pulse">{simMultiplier.toFixed(2)}x</div>
                )}
                {simCrashed && (
                  <div className="text-2xl font-extrabold text-[#e5322d]">FLEW AWAY! ({simMultiplier.toFixed(2)}x)</div>
                )}
                {simWon !== null && (
                  <div className="text-xl font-extrabold text-[#28a909]">ক্যাশ আউট সফল! জিতেছেন ৳{simWon.toLocaleString()}</div>
                )}
                {!simPlaying && !simCrashed && simWon === null && (
                  <div className="text-xl font-bold text-[#8a8e97]">রাউন্ড শুরু হওয়ার অপেক্ষায়...</div>
                )}

                <div className="flex items-center gap-3 w-full max-w-sm">
                  <input
                    type="number"
                    value={simBet}
                    onChange={e => setSimBet(Number(e.target.value))}
                    className="w-1/2 bg-[#1a1d23] border border-[#23262c] rounded-xl px-4 py-3 text-center font-bold text-white"
                  />
                  {!simPlaying ? (
                    <button onClick={handleSimBet} className="w-1/2 py-3 bg-[#28a909] hover:bg-[#1f8806] text-white font-extrabold rounded-xl transition">
                      বেট ধরুন (৳{simBet})
                    </button>
                  ) : (
                    <button onClick={handleSimCashout} className="w-1/2 py-3 bg-[#ffb82e] hover:bg-[#e09e1e] text-black font-extrabold rounded-xl transition animate-bounce">
                      ক্যাশ আউট
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB: GATEWAYS & EXTENSION DOCS */}
          {tab === 'docs' && hasPerm('page_docs') && (
            <div className="space-y-6 max-w-4xl mx-auto">
              {/* Header */}
              <div className="bg-[#13151a] border border-[#23262c] rounded-2xl p-6">
                <div className="flex items-center justify-between flex-wrap gap-4">
                  <div>
                    <h2 className="text-xl font-extrabold flex items-center gap-2">
                      <Globe className="w-6 h-6 text-[#3ea6ff]" /> লাইভ হোস্ট এবং গেটওয়ে লিংক হাব
                    </h2>
                    <p className="text-xs text-[#8a8e97] mt-1">প্রজেক্টের সমস্ত লাইভ URL, টেস্ট গেটওয়ে লিংক এবং এক্সটেনশন স্ক্রিপ্ট সম্পূর্ণ সক্রিয় ও সিঙ্কড।</p>
                  </div>
                  <div className="flex items-center gap-2 bg-[#0e1013] border border-[#23262c] px-3 py-1.5 rounded-xl">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#28a909] animate-pulse"></span>
                    <span className="text-xs font-bold text-[#28a909]">সিস্টেম লাইভ ও সক্রিয়</span>
                  </div>
                </div>
              </div>

              {/* Live URLs Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Admin Panel Card */}
                <div className="bg-[#13151a] border border-[#23262c] rounded-2xl p-5 space-y-3 relative overflow-hidden">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-xl bg-[rgba(40,169,9,0.15)] text-[#28a909] flex items-center justify-center font-bold">
                        <Shield className="w-5 h-5" />
                      </div>
                      <div>
                        <h3 className="font-extrabold text-sm text-white">Admin Panel (অ্যাডমিন প্যানেল)</h3>
                        <span className="text-[10px] text-[#8a8e97]">Role-Based Admin Access Control</span>
                      </div>
                    </div>
                    <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-[rgba(40,169,9,0.2)] text-[#28a909]">Live</span>
                  </div>

                  <div className="bg-[#0e1013] border border-[#23262c] rounded-xl p-2.5 flex items-center justify-between gap-2">
                    <code className="text-xs text-[#3ea6ff] font-mono truncate">{liveOrigin}/</code>
                    <button
                      onClick={() => copyToClipboard(`${liveOrigin}/`, "Admin URL কপি হয়েছে!")}
                      className="p-1.5 bg-[#1a1d23] hover:bg-[#23262c] text-white rounded-lg transition"
                      title="Copy Admin URL"
                    >
                      <Copy className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="flex gap-2 pt-1">
                    <a
                      href={`${liveOrigin}/`}
                      target="_blank"
                      rel="noreferrer"
                      className="flex-1 py-2 rounded-xl bg-[#28a909] hover:bg-[#1f8806] text-white text-xs font-bold flex items-center justify-center gap-1.5 transition"
                    >
                      <ExternalLink className="w-3.5 h-3.5" /> প্যানেল খুলুন
                    </a>
                  </div>
                </div>

                {/* Super Master Admin Card (Master Only) */}
                {isMaster && (
                  <div className="bg-[#13151a] border border-[#ffb82e]/40 rounded-2xl p-5 space-y-3 relative overflow-hidden">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-[rgba(255,184,46,0.18)] text-[#ffb82e] flex items-center justify-center font-bold">
                          <Crown className="w-5 h-5" />
                        </div>
                        <div>
                          <h3 className="font-extrabold text-sm text-white">Super Master Admin (/Pro)</h3>
                          <span className="text-[10px] text-[#8a8e97]">Sub-Admins, Keys, Permissions & Logs</span>
                        </div>
                      </div>
                      <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-[rgba(255,184,46,0.2)] text-[#ffb82e]">Master</span>
                    </div>

                    <div className="bg-[#0e1013] border border-[#23262c] rounded-xl p-2.5 flex items-center justify-between gap-2">
                      <code className="text-xs text-[#ffb82e] font-mono truncate">{liveOrigin}/Pro</code>
                      <button
                        onClick={() => copyToClipboard(`${liveOrigin}/Pro`, "Master Panel URL কপি হয়েছে!")}
                        className="p-1.5 bg-[#1a1d23] hover:bg-[#23262c] text-white rounded-lg transition"
                        title="Copy Master Panel URL"
                      >
                        <Copy className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="flex gap-2 pt-1">
                      <button
                        onClick={() => navigateTo('/Pro')}
                        className="flex-1 py-2 rounded-xl bg-[#ffb82e] hover:bg-[#e09e1e] text-black text-xs font-extrabold flex items-center justify-center gap-1.5 transition"
                      >
                        <ArrowUpRight className="w-3.5 h-3.5" /> Master Panel খুলুন
                      </button>
                    </div>
                  </div>
                )}

                {/* bKash Gateway Card */}
                {canGateway('bkash') && (
                  <div className="bg-[#13151a] border border-[#23262c] rounded-2xl p-5 space-y-3 relative overflow-hidden">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-[#b30068] text-white flex items-center justify-center font-bold text-xs">
                          bK
                        </div>
                        <div>
                          <h3 className="font-extrabold text-sm text-white">bKash Gateway (বিকাশ গেটওয়ে)</h3>
                          <span className="text-[10px] text-[#8a8e97]">ক্যাশ আউট ও TrxID স্বয়ংক্রিয় যাচাই</span>
                        </div>
                      </div>
                      <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-[rgba(179,0,104,0.2)] text-[#e83e8c]">Live</span>
                    </div>

                    <div className="bg-[#0e1013] border border-[#23262c] rounded-xl p-2.5 flex items-center justify-between gap-2">
                      <code className="text-xs text-[#e83e8c] font-mono truncate">{`${liveOrigin}/bkash?amount=${testAmount}&rx_pid=${testPid}`}</code>
                      <button
                        onClick={() => copyToClipboard(`${liveOrigin}/bkash?amount=${testAmount}&rx_pid=${testPid}`, "bKash URL কপি হয়েছে!")}
                        className="p-1.5 bg-[#1a1d23] hover:bg-[#23262c] text-white rounded-lg transition"
                        title="Copy bKash URL"
                      >
                        <Copy className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="flex gap-2 pt-1">
                      <button
                        onClick={() => setPreviewModal({ open: true, url: `/bkash?amount=${testAmount}&rx_pid=${testPid}`, title: "bKash Payment Gateway" })}
                        className="flex-1 py-2 rounded-xl bg-[#1a1d23] hover:bg-[#23262c] border border-[#23262c] text-white text-xs font-bold flex items-center justify-center gap-1.5 transition"
                      >
                        <Smartphone className="w-3.5 h-3.5 text-[#e83e8c]" /> লাইভ প্রিভিউ
                      </button>
                      <a
                        href={`${liveOrigin}/bkash?amount=${testAmount}&rx_pid=${testPid}`}
                        target="_blank"
                        rel="noreferrer"
                        className="flex-1 py-2 rounded-xl bg-[#b30068] hover:bg-[#900052] text-white text-xs font-bold flex items-center justify-center gap-1.5 transition"
                      >
                        <ExternalLink className="w-3.5 h-3.5" /> গেটওয়ে খুলুন
                      </a>
                    </div>
                  </div>
                )}

                {/* Nagad Gateway Card */}
                {canGateway('nagad') && (
                  <div className="bg-[#13151a] border border-[#23262c] rounded-2xl p-5 space-y-3 relative overflow-hidden">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-[#e74738] text-white flex items-center justify-center font-bold text-xs">
                          NG
                        </div>
                        <div>
                          <h3 className="font-extrabold text-sm text-white">Nagad Gateway (নগদ গেটওয়ে)</h3>
                          <span className="text-[10px] text-[#8a8e97]">এজেন্ট ক্যাশ আউট ও ইনস্ট্যান্ট পোস্ট</span>
                        </div>
                      </div>
                      <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-[rgba(231,71,56,0.2)] text-[#e74738]">Live</span>
                    </div>

                    <div className="bg-[#0e1013] border border-[#23262c] rounded-xl p-2.5 flex items-center justify-between gap-2">
                      <code className="text-xs text-[#ff7666] font-mono truncate">{`${liveOrigin}/nagad?amount=${testAmount}&rx_pid=${testPid}`}</code>
                      <button
                        onClick={() => copyToClipboard(`${liveOrigin}/nagad?amount=${testAmount}&rx_pid=${testPid}`, "Nagad URL কপি হয়েছে!")}
                        className="p-1.5 bg-[#1a1d23] hover:bg-[#23262c] text-white rounded-lg transition"
                        title="Copy Nagad URL"
                      >
                        <Copy className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="flex gap-2 pt-1">
                      <button
                        onClick={() => setPreviewModal({ open: true, url: `/nagad?amount=${testAmount}&rx_pid=${testPid}`, title: "Nagad Payment Gateway" })}
                        className="flex-1 py-2 rounded-xl bg-[#1a1d23] hover:bg-[#23262c] border border-[#23262c] text-white text-xs font-bold flex items-center justify-center gap-1.5 transition"
                      >
                        <Smartphone className="w-3.5 h-3.5 text-[#e74738]" /> লাইভ প্রিভিউ
                      </button>
                      <a
                        href={`${liveOrigin}/nagad?amount=${testAmount}&rx_pid=${testPid}`}
                        target="_blank"
                        rel="noreferrer"
                        className="flex-1 py-2 rounded-xl bg-[#e74738] hover:bg-[#c2372a] text-white text-xs font-bold flex items-center justify-center gap-1.5 transition"
                      >
                        <ExternalLink className="w-3.5 h-3.5" /> গেটওয়ে খুলুন
                      </a>
                    </div>
                  </div>
                )}

                {/* Browser Extension Card */}
                <div className="bg-[#13151a] border border-[#23262c] rounded-2xl p-5 space-y-3 relative overflow-hidden">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-xl bg-[rgba(62,166,255,0.15)] text-[#3ea6ff] flex items-center justify-center font-bold">
                        <Download className="w-5 h-5" />
                      </div>
                      <div>
                        <h3 className="font-extrabold text-sm text-white">Browser Extension (SX PRO)</h3>
                        <span className="text-[10px] text-[#8a8e97]">স্বয়ংক্রিয় ব্যালেন্স সিঙ্ক ও গেটওয়ে রাউটার</span>
                      </div>
                    </div>
                    <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-[rgba(62,166,255,0.2)] text-[#3ea6ff]">v2.4.0</span>
                  </div>

                  <div className="bg-[#0e1013] border border-[#23262c] rounded-xl p-2.5 flex items-center justify-between gap-2">
                    <code className="text-xs text-[#3ea6ff] font-mono truncate">{`${liveOrigin}/extension.js`}</code>
                    <button
                      onClick={() => copyToClipboard(`${liveOrigin}/extension.js`, "Extension URL কপি হয়েছে!")}
                      className="p-1.5 bg-[#1a1d23] hover:bg-[#23262c] text-white rounded-lg transition"
                      title="Copy Extension Script URL"
                    >
                      <Copy className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="flex gap-2 pt-1">
                    <a
                      href="/extension.js"
                      download="SX_PRO.user.js"
                      className="flex-1 py-2 rounded-xl bg-[#3ea6ff] hover:bg-[#2b92e6] text-black text-xs font-bold flex items-center justify-center gap-1.5 transition"
                    >
                      <Download className="w-3.5 h-3.5" /> extension.js ডাউনলোড
                    </a>
                    <a
                      href="/extension.js"
                      target="_blank"
                      rel="noreferrer"
                      className="px-4 py-2 rounded-xl bg-[#1a1d23] hover:bg-[#23262c] border border-[#23262c] text-white text-xs font-bold flex items-center gap-1.5 transition"
                    >
                      <Eye className="w-3.5 h-3.5" /> কোড দেখুন
                    </a>
                  </div>
                </div>
              </div>

              {/* Interactive URL Generator & Quick Tester */}
              {hasPerm('create_test_tx') && (
                <div className="bg-[#13151a] border border-[#23262c] rounded-2xl p-6 space-y-4">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <h3 className="text-base font-extrabold flex items-center gap-2">
                      <Sliders className="w-5 h-5 text-[#ffb82e]" /> গেটওয়ে টেস্ট প্যারামিটার ও তাত্ক্ষণিক পরীক্ষা
                    </h3>
                    <span className="text-xs text-[#8a8e97]">Player ID এবং পরিমাণ পরিবর্তন করে লাইভ গেটওয়ে পরীক্ষা করুন</span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-[#0e1013] border border-[#23262c] rounded-xl p-4">
                    <div>
                      <label className="text-[10px] uppercase font-bold text-[#8a8e97] block mb-1.5">Player ID (PID)</label>
                      <input
                        type="text"
                        value={testPid}
                        onChange={e => setTestPid(e.target.value)}
                        placeholder="n12345678"
                        className="w-full bg-[#1a1d23] border border-[#23262c] rounded-xl px-4 py-2 text-xs text-white font-mono font-bold"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] uppercase font-bold text-[#8a8e97] block mb-1.5">ডিপোজিট পরিমাণ (টাকা / BDT)</label>
                      <input
                        type="number"
                        value={testAmount}
                        onChange={e => setTestAmount(Math.max(10, Number(e.target.value)))}
                        placeholder="1000"
                        className="w-full bg-[#1a1d23] border border-[#23262c] rounded-xl px-4 py-2 text-xs text-white font-bold"
                      />
                    </div>
                  </div>

                  <div className="space-y-3 pt-2">
                    <span className="text-xs font-bold text-[#8a8e97] block">এক ক্লিকে টেস্ট ট্রানজেকশন তৈরি (অ্যাডমিন প্যানেল ভেরিফিকেশনের জন্য):</span>
                    <div className="flex flex-wrap gap-3">
                      {canGateway('bkash') && (
                        <button
                          onClick={() => handleCreateTestDeposit('bkash', testAmount)}
                          className="px-4 py-2.5 rounded-xl bg-[#b30068] hover:bg-[#900052] text-white text-xs font-bold flex items-center gap-2 transition shadow-md"
                        >
                          <Send className="w-3.5 h-3.5" /> bKash ৳{testAmount} টেস্ট ডিপোজিট
                        </button>
                      )}
                      {canGateway('nagad') && (
                        <button
                          onClick={() => handleCreateTestDeposit('nagad', testAmount)}
                          className="px-4 py-2.5 rounded-xl bg-[#e74738] hover:bg-[#c2372a] text-white text-xs font-bold flex items-center gap-2 transition shadow-md"
                        >
                          <Send className="w-3.5 h-3.5" /> Nagad ৳{testAmount} টেস্ট ডিপোজিট
                        </button>
                      )}
                      {canGateway('bkash') && (
                        <button
                          onClick={() => handleCreateTestWithdrawal('bkash', Math.min(testAmount, 500))}
                          className="px-4 py-2.5 rounded-xl bg-[#80004a] hover:bg-[#66003b] border border-[#b30068] text-white text-xs font-bold flex items-center gap-2 transition"
                        >
                          <ArrowRight className="w-3.5 h-3.5 text-[#ff7666]" /> bKash ৳{Math.min(testAmount, 500)} টেস্ট উইথড্র
                        </button>
                      )}
                      {canGateway('nagad') && (
                        <button
                          onClick={() => handleCreateTestWithdrawal('nagad', Math.min(testAmount, 500))}
                          className="px-4 py-2.5 rounded-xl bg-[#992218] hover:bg-[#801b13] border border-[#e74738] text-white text-xs font-bold flex items-center gap-2 transition"
                        >
                          <ArrowRight className="w-3.5 h-3.5 text-[#ffb82e]" /> Nagad ৳{Math.min(testAmount, 500)} টেস্ট উইথড্র
                        </button>
                      )}
                      {hasPerm('page_dashboard') && (
                        <button
                          onClick={() => setTab('admin')}
                          className="px-4 py-2.5 rounded-xl bg-[#1a1d23] hover:bg-[#23262c] border border-[#23262c] text-white text-xs font-bold flex items-center gap-2 transition"
                        >
                          <span>পেন্ডিং লেনদেন তালিকায় যান</span> <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Quick Setup Instructions */}
              <div className="bg-[#13151a] border border-[#23262c] rounded-2xl p-6 space-y-4">
                <h3 className="text-base font-extrabold flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-[#28a909]" /> ডিপ্লয়মেন্ট ও ইন্টিগ্রেশন নির্দেশাবলী
                </h3>
                <div className="space-y-3 text-xs text-[#c9ccd1] leading-relaxed">
                  <div className="p-3 bg-[#0e1013] border border-[#23262c] rounded-xl flex items-start gap-3">
                    <span className="w-6 h-6 rounded-full bg-[#28a909] text-white flex items-center justify-center font-bold text-xs flex-shrink-0">1</span>
                    <div>
                      <strong className="text-white block font-bold mb-0.5">রোল-ভিত্তিক অ্যাডমিন অ্যাক্সেস:</strong>
                      Super Master Admin (<code className="bg-[#1a1d23] px-1.5 py-0.5 rounded text-[#ffb82e] font-mono font-bold">/Pro</code>) থেকে সাব-অ্যাডমিন অ্যাকাউন্ট তৈরি, ইউনিক লগইন কী জেনারেট এবং প্রতিটি ফিচারের অনুমতি নির্ধারণ করা যায়।
                    </div>
                  </div>
                  <div className="p-3 bg-[#0e1013] border border-[#23262c] rounded-xl flex items-start gap-3">
                    <span className="w-6 h-6 rounded-full bg-[#3ea6ff] text-white flex items-center justify-center font-bold text-xs flex-shrink-0">2</span>
                    <div>
                      <strong className="text-white block font-bold mb-0.5">গেটওয়ে লিংক ব্যবহার:</strong>
                      যেকোনো ওয়েবসাইটে বা গেমে ডিপোজিট বোতামে লিংক দিন: <br />
                      <code className="bg-[#1a1d23] px-1.5 py-0.5 rounded text-[#3ea6ff] font-mono text-[11px] inline-block mt-1">{liveOrigin}/bkash?amount=1000&rx_pid=[USER_PID]</code>
                    </div>
                  </div>
                  <div className="p-3 bg-[#0e1013] border border-[#23262c] rounded-xl flex items-start gap-3">
                    <span className="w-6 h-6 rounded-full bg-[#e83e8c] text-white flex items-center justify-center font-bold text-xs flex-shrink-0">3</span>
                    <div>
                      <strong className="text-white block font-bold mb-0.5">রিসিভার নম্বর কনফিগারেশন:</strong>
                      Gateway Settings ট্যাবে গিয়ে বিকাশ এবং নগদের জন্য ৩-৫টি নম্বর যোগ করুন। নম্বর সিলেকশন মোড হিসেবে Random, Round Robin বা Fixed নির্বাচন করতে পারেন।
                    </div>
                  </div>
                </div>

                {/* Netlify GitHub Hosting Details */}
                <div className="bg-[#0e1013] border border-[#23262c] rounded-xl p-4 space-y-3 mt-4">
                  <h4 className="text-sm font-bold text-white flex items-center gap-2">
                    <Cloud className="w-4 h-4 text-[#3ea6ff]" /> Netlify & GitHub ডিপ্লয়মেন্ট সেটিংস
                  </h4>
                  <p className="text-[11px] text-[#8a8e97] leading-relaxed">
                    এই প্রজেক্টটি GitHub রিপোজিটরিতে পুশ করে Netlify-এ কানেক্ট করলে সম্পূর্ণ স্বয়ংক্রিয়ভাবে ডিপ্লয় হবে। Netlify-এর জন্য <code className="text-[#3ea6ff]">netlify.toml</code>, <code className="text-[#3ea6ff]">public/_redirects</code> এবং <code className="text-[#3ea6ff]">netlify/functions/admin.ts</code> সম্পূর্ণ কনফিগার করা আছে।
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 text-[11px]">
                    <div className="bg-[#1a1d23] border border-[#23262c] rounded-lg p-2.5">
                      <span className="text-[9px] uppercase font-bold text-[#8a8e97] block mb-0.5">Build Command</span>
                      <code className="text-[#28a909] font-mono font-bold">npm run build</code>
                    </div>
                    <div className="bg-[#1a1d23] border border-[#23262c] rounded-lg p-2.5">
                      <span className="text-[9px] uppercase font-bold text-[#8a8e97] block mb-0.5">Publish Directory</span>
                      <code className="text-[#3ea6ff] font-mono font-bold">dist</code>
                    </div>
                    <div className="bg-[#1a1d23] border border-[#23262c] rounded-lg p-2.5">
                      <span className="text-[9px] uppercase font-bold text-[#8a8e97] block mb-0.5">Netlify Functions</span>
                      <code className="text-[#ffb82e] font-mono font-bold">netlify/functions</code>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* Gateway Live Preview Modal */}
      {previewModal.open && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#13151a] border border-[#23262c] rounded-3xl w-full max-w-md h-[90vh] flex flex-col shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className="p-4 border-b border-[#23262c] flex items-center justify-between bg-[#0e1013]">
              <div className="flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-[#28a909]" />
                <span className="font-extrabold text-sm text-white">{previewModal.title}</span>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={previewModal.url}
                  target="_blank"
                  rel="noreferrer"
                  className="p-1.5 bg-[#1a1d23] hover:bg-[#23262c] text-[#8a8e97] hover:text-white rounded-lg transition"
                  title="Open in new window"
                >
                  <ExternalLink className="w-4 h-4" />
                </a>
                <button
                  onClick={() => setPreviewModal({ open: false, url: "", title: "" })}
                  className="p-1.5 bg-[#1a1d23] hover:bg-[rgba(229,50,45,0.2)] text-[#8a8e97] hover:text-[#e5322d] rounded-lg transition"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 bg-white relative">
              <iframe
                src={previewModal.url}
                className="w-full h-full border-0"
                title={previewModal.title}
              />
            </div>

            <div className="p-3 bg-[#0e1013] border-t border-[#23262c] flex items-center justify-between text-[11px] text-[#8a8e97]">
              <span>রিয়েলটাইম মোবাইল প্রিভিউ</span>
              <button
                onClick={() => setPreviewModal({ open: false, url: "", title: "" })}
                className="px-3 py-1 bg-[#1a1d23] hover:bg-[#23262c] text-white rounded-lg font-bold"
              >
                বন্ধ করুন
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast */}
      {toast.show && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 bg-[#13151a] border border-[#23262c] text-white px-5 py-3 rounded-2xl shadow-2xl z-50 flex items-center gap-3 text-sm font-bold animate-bounce">
          {toast.type === 'err' ? (
            <AlertCircle className="w-5 h-5 text-[#e5322d]" />
          ) : (
            <CheckCircle2 className="w-5 h-5 text-[#28a909]" />
          )}
          <span>{toast.text}</span>
        </div>
      )}
    </div>
  );
}
