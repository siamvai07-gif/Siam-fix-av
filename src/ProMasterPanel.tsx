/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  Crown, Shield, Users, Key, Lock, Unlock, Plus, Trash2, Edit3, RefreshCw,
  Check, X, Copy, Activity, Settings, Globe, AlertTriangle, LogOut,
  CheckCircle2, Ban, ArrowLeft, Sliders, Eye, ShieldAlert, Search
} from 'lucide-react';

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

export interface AdminAccount {
  id: string;
  name: string;
  role: 'admin';
  status: 'active' | 'blocked';
  keyHint: string;
  permissions: AdminPermissions;
  allowedGateways: AllowedGateways;
  notes: string;
  createdAt: number;
  updatedAt: number;
  lastLoginAt: number | null;
  createdBy: string;
}

export interface ActivityLogEntry {
  id: string;
  actorId: string;
  actorName: string;
  actorRole: string;
  action: string;
  target: string;
  details: string;
  status: 'success' | 'denied' | 'failed';
  timestamp: number;
}

export const DEFAULT_SUB_ADMIN_PERMISSIONS: AdminPermissions = {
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

const PERMISSION_GROUPS: {
  title: string;
  items: { key: AdminPermissionKey; label: string; desc: string }[];
}[] = [
  {
    title: 'পেজ অ্যাক্সেস (Pages)',
    items: [
      { key: 'page_dashboard', label: 'Admin Panel', desc: 'মূল অপারেশন ড্যাশবোর্ড' },
      { key: 'page_gateway_settings', label: 'Gateway Settings', desc: 'পেমেন্ট গেটওয়ে নম্বর ও সেটিংস' },
      { key: 'page_simulator', label: 'Aviator Simulator', desc: 'গেম সিমুলেটর পেজ' },
      { key: 'page_docs', label: 'Gateways & Extension', desc: 'গেটওয়ে লিংক ও এক্সটেনশন হাব' },
    ],
  },
  {
    title: 'ইউজার কন্ট্রোল (User Management)',
    items: [
      { key: 'view_stats', label: 'View KPI Stats', desc: 'মোট ইউজার ও ব্যালেন্স কার্ড দেখা' },
      { key: 'view_users', label: 'View Users Table', desc: 'ইউজার তালিকা ও সার্চ' },
      { key: 'create_user', label: 'Create User', desc: 'নতুন প্লেয়ার তৈরি' },
      { key: 'edit_balance', label: 'Edit User Balance', desc: 'ব্যালেন্স যোগ বা কমানো' },
      { key: 'block_user', label: 'Block / Unblock User', desc: 'ইউজার অ্যাকাউন্ট স্থগিত/চালু' },
      { key: 'delete_user', label: 'Delete User', desc: 'ইউজার স্থায়ীভাবে ডিলিট' },
    ],
  },
  {
    title: 'লেনদেন ও মেসেজ (Transactions & Logs)',
    items: [
      { key: 'view_deposits', label: 'View Deposits', desc: 'পেন্ডিং ডিপোজিট তালিকা দেখা' },
      { key: 'approve_deposits', label: 'Confirm Deposits', desc: 'ডিপোজিট অনুমোদন ও ব্যালেন্স ক্রেডিট' },
      { key: 'reject_deposits', label: 'Reject Deposits', desc: 'ডিপোজিট বাতিল করা' },
      { key: 'view_withdrawals', label: 'View Withdrawals', desc: 'পেন্ডিং উইথড্র তালিকা দেখা' },
      { key: 'approve_withdrawals', label: 'Confirm Withdrawals', desc: 'উইথড্র পেমেন্ট নিশ্চিত করা' },
      { key: 'reject_withdrawals', label: 'Reject Withdrawals', desc: 'উইথড্র বাতিল ও ব্যালেন্স রিফান্ড' },
      { key: 'view_tx_history', label: 'Transaction History', desc: 'সকল লেনদেনের ইতিহাস দেখা' },
      { key: 'view_messages', label: 'View Messages', desc: 'সিস্টেম মেসেজ লগ দেখা' },
    ],
  },
  {
    title: 'গেটওয়ে ও টেস্টিং (Gateway & Tools)',
    items: [
      { key: 'edit_gateway_numbers', label: 'Edit Receiver Numbers', desc: 'বিকাশ/নগদ নম্বর ও রোটেশন মোড' },
      { key: 'edit_gateway_urls', label: 'Edit Gateway URLs/Logo', desc: 'লিংক, লোগো ও নির্দেশনা এডিট' },
      { key: 'create_test_tx', label: 'Create Test Transactions', desc: 'টেস্ট ডিপোজিট/উইথড্র জেনারেটর' },
    ],
  },
];

const PRESETS: { name: string; perms: Partial<AdminPermissions> }[] = [
  {
    name: 'Deposit Officer',
    perms: {
      page_dashboard: true,
      view_stats: true,
      view_users: true,
      view_deposits: true,
      approve_deposits: true,
      reject_deposits: true,
      view_tx_history: true,
      view_messages: true,
    },
  },
  {
    name: 'Withdraw Officer',
    perms: {
      page_dashboard: true,
      view_stats: true,
      view_users: true,
      view_withdrawals: true,
      approve_withdrawals: true,
      reject_withdrawals: true,
      view_tx_history: true,
    },
  },
  {
    name: 'Full Operator',
    perms: {
      page_dashboard: true,
      page_gateway_settings: true,
      page_simulator: true,
      page_docs: true,
      view_stats: true,
      view_users: true,
      create_user: true,
      edit_balance: true,
      block_user: true,
      delete_user: false,
      view_deposits: true,
      approve_deposits: true,
      reject_deposits: true,
      view_withdrawals: true,
      approve_withdrawals: true,
      reject_withdrawals: true,
      view_tx_history: true,
      view_messages: true,
      edit_gateway_numbers: true,
      edit_gateway_urls: false,
      create_test_tx: true,
    },
  },
  {
    name: 'Viewer Only',
    perms: {
      page_dashboard: true,
      view_stats: true,
      view_users: true,
      view_deposits: true,
      view_withdrawals: true,
      view_tx_history: true,
      view_messages: true,
    },
  },
];

function emptyPermissions(): AdminPermissions {
  const out = {} as AdminPermissions;
  for (const g of PERMISSION_GROUPS) {
    for (const item of g.items) out[item.key] = false;
  }
  return out;
}

interface ProMasterPanelProps {
  callAdminApi: (action: string, payload?: any) => Promise<any>;
  connected: boolean;
  usersCount: number;
  pendingDepositsCount: number;
  pendingWithdrawalsCount: number;
  settings: any;
  setSettings: React.Dispatch<React.SetStateAction<any>>;
  showToast: (text: string, type?: string) => void;
  copyToClipboard: (text: string, label?: string) => void;
  onNavigateOperations: () => void;
  onLogout: () => void;
}

export default function ProMasterPanel({
  callAdminApi,
  connected,
  usersCount,
  pendingDepositsCount,
  pendingWithdrawalsCount,
  settings,
  setSettings,
  showToast,
  copyToClipboard,
  onNavigateOperations,
  onLogout,
}: ProMasterPanelProps) {
  const [proTab, setProTab] = useState<'admins' | 'global' | 'logs'>('admins');
  const [admins, setAdmins] = useState<AdminAccount[]>([]);
  const [logs, setLogs] = useState<ActivityLogEntry[]>([]);
  const [loadingAdmins, setLoadingAdmins] = useState(false);
  const [loadingLogs, setLoadingLogs] = useState(false);

  // Filters
  const [adminSearch, setAdminSearch] = useState('');
  const [adminStatusFilter, setAdminStatusFilter] = useState<'all' | 'active' | 'blocked'>('all');
  const [logSearch, setLogSearch] = useState('');
  const [logStatusFilter, setLogStatusFilter] = useState<'all' | 'success' | 'denied' | 'failed'>('all');

  // Create/Edit Modal
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingAdmin, setEditingAdmin] = useState<AdminAccount | null>(null);
  const [formName, setFormName] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [formPerms, setFormPerms] = useState<AdminPermissions>({ ...DEFAULT_SUB_ADMIN_PERMISSIONS });
  const [formGateways, setFormGateways] = useState<AllowedGateways>({ bkash: true, nagad: true });
  const [savingAdmin, setSavingAdmin] = useState(false);

  // One-time revealed key modal
  const [revealedKeyInfo, setRevealedKeyInfo] = useState<{
    open: boolean;
    adminName: string;
    plainKey: string;
    isNew: boolean;
  }>({ open: false, adminName: '', plainKey: '', isNew: true });

  // Inline confirmation states
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmRegenId, setConfirmRegenId] = useState<string | null>(null);
  const [savingGlobal, setSavingGlobal] = useState(false);

  const loadAdmins = useCallback(async () => {
    setLoadingAdmins(true);
    const res = await callAdminApi('admins.list');
    setLoadingAdmins(false);
    if (res && res.ok && Array.isArray(res.admins)) {
      setAdmins(res.admins);
    } else if (res && res.error) {
      showToast(res.error, 'err');
    }
  }, [callAdminApi, showToast]);

  const loadLogs = useCallback(async () => {
    setLoadingLogs(true);
    const res = await callAdminApi('logs.list');
    setLoadingLogs(false);
    if (res && res.ok && Array.isArray(res.logs)) {
      setLogs(res.logs);
    } else if (res && res.error) {
      showToast(res.error, 'err');
    }
  }, [callAdminApi, showToast]);

  useEffect(() => {
    loadAdmins();
    loadLogs();
  }, [loadAdmins, loadLogs]);

  const openCreateModal = () => {
    setEditingAdmin(null);
    setFormName('');
    setFormNotes('');
    setFormPerms({ ...DEFAULT_SUB_ADMIN_PERMISSIONS });
    setFormGateways({ bkash: true, nagad: true });
    setEditorOpen(true);
  };

  const openEditModal = (adm: AdminAccount) => {
    setEditingAdmin(adm);
    setFormName(adm.name);
    setFormNotes(adm.notes || '');
    setFormPerms({ ...emptyPermissions(), ...adm.permissions });
    setFormGateways({ bkash: adm.allowedGateways?.bkash !== false, nagad: adm.allowedGateways?.nagad !== false });
    setEditorOpen(true);
  };

  const applyPreset = (presetPerms: Partial<AdminPermissions>) => {
    setFormPerms({ ...emptyPermissions(), ...presetPerms });
  };

  const toggleAllPerms = (enable: boolean) => {
    const next = emptyPermissions();
    for (const k of Object.keys(next) as AdminPermissionKey[]) {
      next[k] = enable;
    }
    setFormPerms(next);
  };

  const handleSaveAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (formName.trim().length < 2) {
      showToast('অ্যাডমিনের নাম কমপক্ষে ২ অক্ষরের দিন', 'err');
      return;
    }
    setSavingAdmin(true);
    if (editingAdmin) {
      const res = await callAdminApi('admins.update', {
        adminId: editingAdmin.id,
        name: formName.trim(),
        notes: formNotes.trim(),
        permissions: formPerms,
        allowedGateways: formGateways,
      });
      setSavingAdmin(false);
      if (res && res.ok) {
        showToast(`${formName.trim()} এর পারমিশন আপডেট হয়েছে`);
        setEditorOpen(false);
        loadAdmins();
        loadLogs();
      } else {
        showToast(res?.error || 'আপডেট ব্যর্থ হয়েছে', 'err');
      }
    } else {
      const res = await callAdminApi('admins.create', {
        name: formName.trim(),
        notes: formNotes.trim(),
        permissions: formPerms,
        allowedGateways: formGateways,
      });
      setSavingAdmin(false);
      if (res && res.ok && res.plainKey) {
        setEditorOpen(false);
        setRevealedKeyInfo({
          open: true,
          adminName: formName.trim(),
          plainKey: res.plainKey,
          isNew: true,
        });
        showToast('নতুন অ্যাডমিন অ্যাকাউন্ট তৈরি হয়েছে!');
        loadAdmins();
        loadLogs();
      } else {
        showToast(res?.error || 'অ্যাডমিন তৈরি ব্যর্থ হয়েছে', 'err');
      }
    }
  };

  const handleToggleBlockAdmin = async (adm: AdminAccount) => {
    const res = await callAdminApi('admins.toggleBlock', { adminId: adm.id });
    if (res && res.ok) {
      showToast(res.status === 'blocked' ? `${adm.name} ব্লক করা হয়েছে` : `${adm.name} আনব্লক করা হয়েছে`);
      loadAdmins();
      loadLogs();
    } else {
      showToast(res?.error || 'স্ট্যাটাস পরিবর্তন ব্যর্থ হয়েছে', 'err');
    }
  };

  const handleRegenerateKey = async (adm: AdminAccount) => {
    const res = await callAdminApi('admins.regenerateKey', { adminId: adm.id });
    setConfirmRegenId(null);
    if (res && res.ok && res.plainKey) {
      setRevealedKeyInfo({
        open: true,
        adminName: adm.name,
        plainKey: res.plainKey,
        isNew: false,
      });
      showToast('নতুন ইউনিক লগইন কী তৈরি হয়েছে (পুরনো সেশন বাতিল)');
      loadAdmins();
      loadLogs();
    } else {
      showToast(res?.error || 'কী রিজেনারেট ব্যর্থ হয়েছে', 'err');
    }
  };

  const handleDeleteAdmin = async (adm: AdminAccount) => {
    const res = await callAdminApi('admins.delete', { adminId: adm.id });
    setConfirmDeleteId(null);
    if (res && res.ok) {
      showToast(`${adm.name} রিমুভ করা হয়েছে`);
      loadAdmins();
      loadLogs();
    } else {
      showToast(res?.error || 'ডিলিট ব্যর্থ হয়েছে', 'err');
    }
  };

  const handleSaveGlobalSettings = async () => {
    setSavingGlobal(true);
    const res = await callAdminApi('settings.saveGlobal', { settings });
    setSavingGlobal(false);
    if (res && res.ok) {
      showToast('গ্লোবাল সিস্টেম সেটিংস সফলভাবে সেভ হয়েছে!');
      loadLogs();
    } else {
      showToast(res?.error || 'সেটিংস সেভ ব্যর্থ হয়েছে', 'err');
    }
  };

  const updateGatewayField = (method: string, field: string, value: any) => {
    setSettings((prev: any) => ({
      ...prev,
      gateways: {
        ...prev.gateways,
        [method]: {
          ...(prev.gateways?.[method] || {}),
          [field]: value,
        },
      },
    }));
  };

  const activeAdminsCount = admins.filter((a) => a.status === 'active').length;
  const blockedAdminsCount = admins.filter((a) => a.status === 'blocked').length;
  const deniedLogsCount = logs.filter((l) => l.status === 'denied').length;

  const filteredAdmins = admins.filter((a) => {
    if (adminStatusFilter !== 'all' && a.status !== adminStatusFilter) return false;
    if (adminSearch.trim()) {
      const q = adminSearch.trim().toLowerCase();
      return (
        a.name.toLowerCase().includes(q) ||
        a.id.toLowerCase().includes(q) ||
        (a.notes || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  const filteredLogs = logs.filter((l) => {
    if (logStatusFilter !== 'all' && l.status !== logStatusFilter) return false;
    if (logSearch.trim()) {
      const q = logSearch.trim().toLowerCase();
      return (
        (l.actorName || '').toLowerCase().includes(q) ||
        (l.action || '').toLowerCase().includes(q) ||
        (l.target || '').toLowerCase().includes(q) ||
        (l.details || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  const countEnabledPerms = (perms: AdminPermissions) =>
    Object.values(perms || {}).filter(Boolean).length;

  return (
    <div className="min-h-screen bg-[#0a0b0e] text-[#e8eaee] p-4 pb-24 max-w-7xl mx-auto font-sans">
      {/* Master Header */}
      <div className="bg-[#13151a] border border-[#ffb82e]/30 rounded-2xl p-4 mb-6 flex items-center justify-between flex-wrap gap-4 shadow-xl">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-gradient-to-tr from-[#ffb82e] to-[#e74738] flex items-center justify-center text-black shadow-lg">
            <Crown className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-lg font-extrabold text-white">RX PAY · Super Master Admin</h1>
              <span className="px-2 py-0.5 rounded-md bg-[rgba(255,184,46,0.18)] border border-[#ffb82e]/40 text-[#ffb82e] font-mono text-[10px] font-bold">
                /Pro
              </span>
              <span
                className={`inline-block w-2.5 h-2.5 rounded-full ${connected ? 'bg-[#28a909]' : 'bg-[#e5322d]'}`}
                title={connected ? 'RTDB Connected' : 'Disconnected'}
              />
            </div>
            <p className="text-xs text-[#8a8e97]">
              Admin Accounts, Granular Permissions, Global Settings & Security Logs
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => setProTab('admins')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
              proTab === 'admins'
                ? 'bg-[#ffb82e] text-black shadow'
                : 'bg-[#1a1d23] text-[#8a8e97] hover:text-white'
            }`}
          >
            <Users className="w-3.5 h-3.5" /> অ্যাডমিন কন্ট্রোল
          </button>
          <button
            onClick={() => setProTab('global')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
              proTab === 'global'
                ? 'bg-[#ffb82e] text-black shadow'
                : 'bg-[#1a1d23] text-[#8a8e97] hover:text-white'
            }`}
          >
            <Settings className="w-3.5 h-3.5" /> গ্লোবাল সেটিংস
          </button>
          <button
            onClick={() => {
              setProTab('logs');
              loadLogs();
            }}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
              proTab === 'logs'
                ? 'bg-[#ffb82e] text-black shadow'
                : 'bg-[#1a1d23] text-[#8a8e97] hover:text-white'
            }`}
          >
            <Activity className="w-3.5 h-3.5" /> অ্যাক্টিভিটি লগ
          </button>
          <button
            onClick={onNavigateOperations}
            className="px-3.5 py-2 rounded-xl bg-[#1a1d23] hover:bg-[#23262c] border border-[#28a909]/40 text-[#28a909] text-xs font-bold flex items-center gap-1.5 transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Operations Panel (/)
          </button>
          <button
            onClick={onLogout}
            className="px-3.5 py-2 rounded-xl bg-[#1a1d23] border border-[#23262c] text-[#8a8e97] hover:text-[#e5322d] hover:border-[#e5322d] text-xs font-bold flex items-center gap-1.5 transition"
          >
            <LogOut className="w-3.5 h-3.5" /> লগআউট
          </button>
        </div>
      </div>

      {/* Master Summary KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-6 gap-3 mb-6">
        <div className="bg-[#13151a] border border-[#23262c] rounded-2xl p-4">
          <div className="w-8 h-8 rounded-lg bg-[rgba(255,184,46,0.12)] text-[#ffb82e] flex items-center justify-center mb-2">
            <Users className="w-4 h-4" />
          </div>
          <span className="text-[10px] uppercase font-bold text-[#8a8e97] block">মোট অ্যাডমিন</span>
          <b className="text-xl font-extrabold">{admins.length}</b>
        </div>
        <div className="bg-[#13151a] border border-[#23262c] rounded-2xl p-4">
          <div className="w-8 h-8 rounded-lg bg-[rgba(40,169,9,0.12)] text-[#28a909] flex items-center justify-center mb-2">
            <CheckCircle2 className="w-4 h-4" />
          </div>
          <span className="text-[10px] uppercase font-bold text-[#8a8e97] block">অ্যাক্টিভ অ্যাডমিন</span>
          <b className="text-xl font-extrabold text-[#28a909]">{activeAdminsCount}</b>
        </div>
        <div className="bg-[#13151a] border border-[#23262c] rounded-2xl p-4">
          <div className="w-8 h-8 rounded-lg bg-[rgba(229,50,45,0.12)] text-[#e5322d] flex items-center justify-center mb-2">
            <Ban className="w-4 h-4" />
          </div>
          <span className="text-[10px] uppercase font-bold text-[#8a8e97] block">ব্লকড অ্যাডমিন</span>
          <b className="text-xl font-extrabold text-[#e5322d]">{blockedAdminsCount}</b>
        </div>
        <div className="bg-[#13151a] border border-[#23262c] rounded-2xl p-4">
          <div className="w-8 h-8 rounded-lg bg-[rgba(62,166,255,0.12)] text-[#3ea6ff] flex items-center justify-center mb-2">
            <ShieldAlert className="w-4 h-4" />
          </div>
          <span className="text-[10px] uppercase font-bold text-[#8a8e97] block">ডিনাইড অ্যাক্সেস</span>
          <b className="text-xl font-extrabold text-[#ffb82e]">{deniedLogsCount}</b>
        </div>
        <div className="bg-[#13151a] border border-[#23262c] rounded-2xl p-4">
          <div className="w-8 h-8 rounded-lg bg-[rgba(40,169,9,0.12)] text-[#28a909] flex items-center justify-center mb-2">
            <Users className="w-4 h-4" />
          </div>
          <span className="text-[10px] uppercase font-bold text-[#8a8e97] block">প্লেয়ার / পেন্ডিং</span>
          <b className="text-xl font-extrabold">
            {usersCount} <span className="text-xs text-[#8a8e97]">({pendingDepositsCount + pendingWithdrawalsCount})</span>
          </b>
        </div>
        <div className="bg-[#13151a] border border-[#23262c] rounded-2xl p-4">
          <div className="w-8 h-8 rounded-lg bg-[rgba(62,166,255,0.12)] text-[#3ea6ff] flex items-center justify-center mb-2">
            <Activity className="w-4 h-4" />
          </div>
          <span className="text-[10px] uppercase font-bold text-[#8a8e97] block">মোট অ্যাক্টিভিটি</span>
          <b className="text-xl font-extrabold">{logs.length}</b>
        </div>
      </div>

      {/* TAB 1: ADMINS MANAGEMENT */}
      {proTab === 'admins' && (
        <div className="space-y-4">
          <div className="bg-[#13151a] border border-[#23262c] rounded-2xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="text-base font-extrabold flex items-center gap-2">
                  <Shield className="w-5 h-5 text-[#ffb82e]" /> অ্যাডমিন অ্যাকাউন্ট ও পারমিশন কন্ট্রোল
                </h2>
                <p className="text-xs text-[#8a8e97]">
                  নতুন অ্যাডমিন তৈরি করুন, ইউনিক লগইন কী জেনারেট করুন এবং প্রতিটি ফিচারের অনুমতি নির্ধারণ করুন।
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={loadAdmins}
                  className="px-3 py-2 bg-[#1a1d23] hover:bg-[#23262c] border border-[#23262c] rounded-xl text-xs font-bold flex items-center gap-1.5 transition"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingAdmins ? 'animate-spin' : ''}`} /> রিফ্রেশ
                </button>
                <button
                  onClick={openCreateModal}
                  className="px-4 py-2 bg-[#28a909] hover:bg-[#1f8806] text-white rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition shadow-lg"
                >
                  <Plus className="w-4 h-4" /> নতুন অ্যাডমিন তৈরি করুন
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-3 mb-4">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-4 h-4 text-[#8a8e97] absolute left-3.5 top-2.5" />
                <input
                  type="search"
                  value={adminSearch}
                  onChange={(e) => setAdminSearch(e.target.value)}
                  placeholder="অ্যাডমিনের নাম বা ID দিয়ে খুঁজুন..."
                  className="w-full bg-[#0e1013] border border-[#23262c] rounded-xl pl-10 pr-4 py-2 text-xs text-white focus:border-[#ffb82e] outline-none"
                />
              </div>
              <div className="flex gap-1 bg-[#0e1013] p-1 rounded-xl border border-[#23262c] text-xs">
                {(['all', 'active', 'blocked'] as const).map((st) => (
                  <button
                    key={st}
                    onClick={() => setAdminStatusFilter(st)}
                    className={`px-3 py-1 rounded-lg font-bold capitalize transition ${
                      adminStatusFilter === st ? 'bg-[#ffb82e] text-black' : 'text-[#8a8e97] hover:text-white'
                    }`}
                  >
                    {st === 'all' ? 'সবগুলো' : st === 'active' ? 'অ্যাক্টিভ' : 'ব্লকড'}
                  </button>
                ))}
              </div>
            </div>

            {filteredAdmins.length === 0 ? (
              <div className="bg-[#0e1013] border border-dashed border-[#23262c] rounded-2xl p-10 text-center space-y-3">
                <Users className="w-10 h-10 text-[#8a8e97] mx-auto opacity-50" />
                <p className="text-sm font-bold text-[#8a8e97]">কোনো অ্যাডমিন অ্যাকাউন্ট পাওয়া যায়নি</p>
                <button
                  onClick={openCreateModal}
                  className="px-4 py-2 bg-[#28a909] hover:bg-[#1f8806] text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" /> প্রথম অ্যাডমিন তৈরি করুন
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredAdmins.map((adm) => {
                  const enabledCount = countEnabledPerms(adm.permissions);
                  const isBlocked = adm.status === 'blocked';
                  return (
                    <div
                      key={adm.id}
                      className={`bg-[#0e1013] border rounded-2xl p-4 space-y-3 transition ${
                        isBlocked ? 'border-[#e5322d]/40 opacity-85' : 'border-[#23262c] hover:border-[#ffb82e]/40'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="font-extrabold text-sm text-white">{adm.name}</h3>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase ${
                                isBlocked
                                  ? 'bg-[rgba(229,50,45,0.18)] text-[#e5322d]'
                                  : 'bg-[rgba(40,169,9,0.18)] text-[#28a909]'
                              }`}
                            >
                              {isBlocked ? 'Blocked' : 'Active'}
                            </span>
                          </div>
                          <p className="text-[11px] font-mono text-[#8a8e97] mt-0.5">{adm.id}</p>
                          {adm.notes && <p className="text-xs text-[#c9ccd1] mt-1">{adm.notes}</p>}
                        </div>
                        <div className="text-right">
                          <span className="text-[10px] font-mono bg-[#1a1d23] border border-[#23262c] px-2 py-1 rounded-lg text-[#3ea6ff] block">
                            Key: {adm.keyHint}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                        <span className="px-2 py-0.5 rounded bg-[#1a1d23] border border-[#23262c] text-[#ffb82e] font-bold">
                          {enabledCount} Permissions
                        </span>
                        {adm.allowedGateways?.bkash && (
                          <span className="px-2 py-0.5 rounded bg-[#b30068]/25 text-[#ff8ac4] font-bold">bKash</span>
                        )}
                        {adm.allowedGateways?.nagad && (
                          <span className="px-2 py-0.5 rounded bg-[#e74738]/25 text-[#ff9387] font-bold">Nagad</span>
                        )}
                        {adm.permissions?.page_gateway_settings && (
                          <span className="px-2 py-0.5 rounded bg-[#3ea6ff]/15 text-[#3ea6ff] font-bold">
                            Gateway Settings
                          </span>
                        )}
                      </div>

                      <div className="text-[10px] text-[#8a8e97] flex items-center justify-between pt-1 border-t border-[#23262c]">
                        <span>
                          সর্বশেষ লগইন: {adm.lastLoginAt ? new Date(adm.lastLoginAt).toLocaleString() : 'এখনো লগইন করেনি'}
                        </span>
                        <span>তৈরি: {adm.createdAt ? new Date(adm.createdAt).toLocaleDateString() : '—'}</span>
                      </div>

                      {/* Actions */}
                      <div className="flex flex-wrap gap-2 pt-1">
                        <button
                          onClick={() => openEditModal(adm)}
                          className="flex-1 min-w-[90px] py-1.5 px-2.5 bg-[#1a1d23] hover:bg-[#23262c] border border-[#23262c] rounded-xl text-xs font-bold text-white flex items-center justify-center gap-1.5 transition"
                        >
                          <Edit3 className="w-3.5 h-3.5 text-[#3ea6ff]" /> এডিট / পারমিশন
                        </button>

                        {confirmRegenId === adm.id ? (
                          <div className="flex items-center gap-1">
                            <button
                              onClick={() => handleRegenerateKey(adm)}
                              className="py-1.5 px-2.5 bg-[#ffb82e] text-black rounded-xl text-[11px] font-extrabold"
                            >
                              নিশ্চিত নতুন কী?
                            </button>
                            <button
                              onClick={() => setConfirmRegenId(null)}
                              className="py-1.5 px-2 bg-[#1a1d23] text-[#8a8e97] rounded-xl text-[11px]"
                            >
                              না
                            </button>
                          </div>
                        ) : (
                          <button
                            onClick={() => setConfirmRegenId(adm.id)}
                            className="py-1.5 px-2.5 bg-[#1a1d23] hover:bg-[#23262c] border border-[#23262c] rounded-xl text-xs font-bold text-[#ffb82e] flex items-center gap-1 transition"
                            title="নতুন ইউনিক কী তৈরি করুন"
                          >
                            <Key className="w-3.5 h-3.5" /> নতুন কী
                          </button>
                        )}

                        <button
                          onClick={() => handleToggleBlockAdmin(adm)}
                          className={`py-1.5 px-2.5 rounded-xl text-xs font-bold flex items-center gap-1 transition ${
                            isBlocked
                              ? 'bg-[#28a909]/20 hover:bg-[#28a909]/30 text-[#28a909]'
                              : 'bg-[#ffb82e]/15 hover:bg-[#ffb82e]/25 text-[#ffb82e]'
                          }`}
                        >
                          {isBlocked ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                          {isBlocked ? 'আনব্লক' : 'ব্লক'}
                        </button>

                        {confirmDeleteId === adm.id ? (
                          <div className="flex items-center gap-1">
                            <button
                              onClick={() => handleDeleteAdmin(adm)}
                              className="py-1.5 px-2.5 bg-[#e5322d] text-white rounded-xl text-[11px] font-extrabold"
                            >
                              ডিলিট নিশ্চিত
                            </button>
                            <button
                              onClick={() => setConfirmDeleteId(null)}
                              className="py-1.5 px-2 bg-[#1a1d23] text-[#8a8e97] rounded-xl text-[11px]"
                            >
                              বাতিল
                            </button>
                          </div>
                        ) : (
                          <button
                            onClick={() => setConfirmDeleteId(adm.id)}
                            className="py-1.5 px-2.5 bg-[#1a1d23] hover:bg-[#e5322d]/20 border border-[#23262c] rounded-xl text-xs font-bold text-[#e5322d] flex items-center gap-1 transition"
                            title="রিমুভ করুন"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: MASTER-ONLY GLOBAL SYSTEM SETTINGS */}
      {proTab === 'global' && (
        <div className="space-y-6 max-w-4xl mx-auto">
          <div className="bg-[#13151a] border border-[#ffb82e]/30 rounded-2xl p-6 space-y-5">
            <div className="flex items-center justify-between flex-wrap gap-3 pb-4 border-b border-[#23262c]">
              <div>
                <h2 className="text-lg font-extrabold flex items-center gap-2 text-white">
                  <Crown className="w-5 h-5 text-[#ffb82e]" /> গ্লোবাল সিস্টেম ও এক্সটেনশন সেটিংস (Master Only)
                </h2>
                <p className="text-xs text-[#8a8e97] mt-0.5">
                  সাব-অ্যাডমিনরা এই গ্লোবাল সেটিংস দেখতে বা পরিবর্তন করতে পারবে না।
                </p>
              </div>
              <button
                onClick={handleSaveGlobalSettings}
                disabled={savingGlobal}
                className="px-5 py-2.5 bg-[#ffb82e] hover:bg-[#e09e1e] text-black font-extrabold rounded-xl text-xs flex items-center gap-2 transition shadow-lg disabled:opacity-60"
              >
                <Check className="w-4 h-4" /> {savingGlobal ? 'সেভ হচ্ছে...' : 'গ্লোবাল সেটিংস সেভ করুন'}
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-[#0e1013] border border-[#23262c] rounded-xl p-4 flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold text-white block">সিস্টেম মাস্টার স্ট্যাটাস</span>
                  <span className="text-[11px] text-[#8a8e97]">বন্ধ করলে এক্সটেনশন ও গেটওয়ে মেইনটেন্যান্স মোডে যাবে</span>
                </div>
                <label className="flex items-center gap-2 cursor-pointer">
                  <span className={`text-xs font-bold ${settings.status !== false ? 'text-[#28a909]' : 'text-[#e5322d]'}`}>
                    {settings.status !== false ? 'সক্রিয়' : 'বন্ধ'}
                  </span>
                  <input
                    type="checkbox"
                    checked={settings.status !== false}
                    onChange={(e) => setSettings((prev: any) => ({ ...prev, status: e.target.checked }))}
                    className="w-5 h-5 accent-[#28a909]"
                  />
                </label>
              </div>

              <div className="bg-[#0e1013] border border-[#23262c] rounded-xl p-4">
                <label className="text-[10px] uppercase font-bold text-[#8a8e97] block mb-1">
                  ডিফল্ট ডেমো ব্যালেন্স (৳)
                </label>
                <input
                  type="number"
                  value={settings.demo_balance ?? 0}
                  onChange={(e) => setSettings((prev: any) => ({ ...prev, demo_balance: Number(e.target.value) }))}
                  className="w-full bg-[#1a1d23] border border-[#23262c] rounded-lg px-3 py-2 text-xs text-white font-bold outline-none focus:border-[#ffb82e]"
                />
              </div>

              <div>
                <label className="text-[10px] uppercase font-bold text-[#8a8e97] block mb-1">
                  Aviator Target URL
                </label>
                <input
                  type="url"
                  value={settings.aviator_url || ''}
                  onChange={(e) => setSettings((prev: any) => ({ ...prev, aviator_url: e.target.value }))}
                  placeholder="https://meek-blini-39d40d.netlify.app/"
                  className="w-full bg-[#0e1013] border border-[#23262c] rounded-xl px-4 py-2.5 text-xs text-white outline-none focus:border-[#ffb82e]"
                />
              </div>

              <div>
                <label className="text-[10px] uppercase font-bold text-[#8a8e97] block mb-1">
                  UI Theme / Design Key
                </label>
                <input
                  type="text"
                  value={settings.design || ''}
                  onChange={(e) => setSettings((prev: any) => ({ ...prev, design: e.target.value }))}
                  placeholder="default"
                  className="w-full bg-[#0e1013] border border-[#23262c] rounded-xl px-4 py-2.5 text-xs text-white outline-none focus:border-[#ffb82e]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="text-[10px] uppercase font-bold text-[#8a8e97] block mb-1">
                  Player Avatar Logos (প্রতি লাইনে একটি URL)
                </label>
                <textarea
                  value={Array.isArray(settings.player_logos) ? settings.player_logos.join('\n') : ''}
                  onChange={(e) =>
                    setSettings((prev: any) => ({
                      ...prev,
                      player_logos: e.target.value
                        .split(/\r?\n/)
                        .map((x) => x.trim())
                        .filter(Boolean),
                    }))
                  }
                  placeholder="https://example.com/avatar1.png"
                  className="w-full bg-[#0e1013] border border-[#23262c] rounded-xl px-3 py-2 text-xs text-white h-24 font-mono outline-none focus:border-[#ffb82e]"
                />
              </div>
              <div>
                <label className="text-[10px] uppercase font-bold text-[#8a8e97] block mb-1">
                  Plane Logos (প্রতি লাইনে একটি URL)
                </label>
                <textarea
                  value={Array.isArray(settings.plane_logos) ? settings.plane_logos.join('\n') : ''}
                  onChange={(e) =>
                    setSettings((prev: any) => ({
                      ...prev,
                      plane_logos: e.target.value
                        .split(/\r?\n/)
                        .map((x) => x.trim())
                        .filter(Boolean),
                    }))
                  }
                  placeholder="https://example.com/plane.png"
                  className="w-full bg-[#0e1013] border border-[#23262c] rounded-xl px-3 py-2 text-xs text-white h-24 font-mono outline-none focus:border-[#ffb82e]"
                />
              </div>
            </div>

            {/* Global Gateway Master Overrides */}
            <div className="pt-4 border-t border-[#23262c] space-y-4">
              <h3 className="text-sm font-extrabold flex items-center gap-2 text-white">
                <Globe className="w-4 h-4 text-[#3ea6ff]" /> গেটওয়ে মাস্টার কন্ট্রোল (bKash & Nagad)
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {(['bkash', 'nagad'] as const).map((m) => {
                  const gw = settings.gateways?.[m] || { enabled: true, url: '', logo_url: '', pick_mode: 'random' };
                  return (
                    <div key={m} className="bg-[#0e1013] border border-[#23262c] rounded-xl p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="font-extrabold text-sm uppercase text-white">{m} Gateway</span>
                        <label className="flex items-center gap-1.5 text-xs cursor-pointer">
                          <span className={gw.enabled !== false ? 'text-[#28a909]' : 'text-[#e5322d]'}>
                            {gw.enabled !== false ? 'চালু' : 'বন্ধ'}
                          </span>
                          <input
                            type="checkbox"
                            checked={gw.enabled !== false}
                            onChange={(e) => updateGatewayField(m, 'enabled', e.target.checked)}
                            className="w-4 h-4 accent-[#28a909]"
                          />
                        </label>
                      </div>
                      <input
                        type="url"
                        value={gw.url || ''}
                        onChange={(e) => updateGatewayField(m, 'url', e.target.value)}
                        placeholder={`Gateway URL (${m})`}
                        className="w-full bg-[#1a1d23] border border-[#23262c] rounded-lg px-3 py-2 text-xs text-white"
                      />
                      <input
                        type="url"
                        value={gw.logo_url || ''}
                        onChange={(e) => updateGatewayField(m, 'logo_url', e.target.value)}
                        placeholder="Logo URL"
                        className="w-full bg-[#1a1d23] border border-[#23262c] rounded-lg px-3 py-2 text-xs text-white"
                      />
                      <select
                        value={gw.pick_mode || 'random'}
                        onChange={(e) => updateGatewayField(m, 'pick_mode', e.target.value)}
                        className="w-full bg-[#1a1d23] border border-[#23262c] rounded-lg px-3 py-2 text-xs text-white"
                      >
                        <option value="random">Random Rotation</option>
                        <option value="round_robin">Round Robin</option>
                        <option value="fixed">Fixed Active Number</option>
                      </select>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: ACTIVITY & SECURITY AUDIT LOGS */}
      {proTab === 'logs' && (
        <div className="bg-[#13151a] border border-[#23262c] rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-extrabold flex items-center gap-2">
                <Activity className="w-5 h-5 text-[#3ea6ff]" /> অ্যাডমিন অ্যাক্টিভিটি ও সিকিউরিটি লগ
              </h2>
              <p className="text-xs text-[#8a8e97]">
                প্রতিটি লগইন, ডিপোজিট/উইথড্র অনুমোদন, সেটিংস পরিবর্তন ও অননুমোদিত চেষ্টার পূর্ণ রেকর্ড
              </p>
            </div>
            <button
              onClick={loadLogs}
              className="px-3 py-2 bg-[#1a1d23] hover:bg-[#23262c] border border-[#23262c] rounded-xl text-xs font-bold flex items-center gap-1.5 transition"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingLogs ? 'animate-spin' : ''}`} /> রিফ্রেশ লগ
            </button>
          </div>

          <div className="flex flex-wrap gap-3">
            <input
              type="search"
              value={logSearch}
              onChange={(e) => setLogSearch(e.target.value)}
              placeholder="🔍 নাম, অ্যাকশন বা টার্গেট দিয়ে খুঁজুন..."
              className="flex-1 min-w-[200px] bg-[#0e1013] border border-[#23262c] rounded-xl px-4 py-2 text-xs text-white outline-none focus:border-[#3ea6ff]"
            />
            <div className="flex gap-1 bg-[#0e1013] p-1 rounded-xl border border-[#23262c] text-xs">
              {(['all', 'success', 'denied', 'failed'] as const).map((st) => (
                <button
                  key={st}
                  onClick={() => setLogStatusFilter(st)}
                  className={`px-3 py-1 rounded-lg font-bold capitalize transition ${
                    logStatusFilter === st ? 'bg-[#3ea6ff] text-black' : 'text-[#8a8e97] hover:text-white'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto max-h-[540px] overflow-y-auto rounded-xl border border-[#23262c]">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#1a1d23] text-[#8a8e97] uppercase font-bold sticky top-0">
                <tr>
                  <th className="p-3">সময়</th>
                  <th className="p-3">অ্যাডমিন / রোল</th>
                  <th className="p-3">অ্যাকশন</th>
                  <th className="p-3">টার্গেট</th>
                  <th className="p-3">বিস্তারিত</th>
                  <th className="p-3 text-right">স্ট্যাটাস</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#23262c]">
                {filteredLogs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-[#8a8e97]">
                      কোনো অ্যাক্টিভিটি লগ পাওয়া যায়নি
                    </td>
                  </tr>
                ) : (
                  filteredLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-[#1a1d23]/40">
                      <td className="p-3 whitespace-nowrap text-[11px] text-[#8a8e97]">
                        {log.timestamp ? new Date(log.timestamp).toLocaleString() : '—'}
                      </td>
                      <td className="p-3">
                        <div className="font-bold text-white flex items-center gap-1.5">
                          {log.actorRole === 'master' && <Crown className="w-3.5 h-3.5 text-[#ffb82e]" />}
                          {log.actorName}
                        </div>
                        <span className="text-[10px] font-mono text-[#8a8e97]">{log.actorId}</span>
                      </td>
                      <td className="p-3 font-mono text-[#3ea6ff] font-bold">{log.action}</td>
                      <td className="p-3 font-mono text-[#c9ccd1]">{log.target || '—'}</td>
                      <td className="p-3 text-[#e8eaee] max-w-xs">{log.details}</td>
                      <td className="p-3 text-right">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase ${
                            log.status === 'success'
                              ? 'bg-[rgba(40,169,9,0.18)] text-[#28a909]'
                              : log.status === 'denied'
                              ? 'bg-[rgba(255,184,46,0.2)] text-[#ffb82e]'
                              : 'bg-[rgba(229,50,45,0.2)] text-[#e5322d]'
                          }`}
                        >
                          {log.status}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* CREATE / EDIT ADMIN MODAL */}
      {editorOpen && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#13151a] border border-[#23262c] rounded-2xl w-full max-w-3xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="p-4 border-b border-[#23262c] flex items-center justify-between bg-[#0e1013]">
              <div className="flex items-center gap-2">
                <Sliders className="w-5 h-5 text-[#ffb82e]" />
                <h3 className="font-extrabold text-sm text-white">
                  {editingAdmin ? `অ্যাডমিন এডিট: ${editingAdmin.name}` : 'নতুন সাব-অ্যাডমিন তৈরি করুন'}
                </h3>
              </div>
              <button
                onClick={() => setEditorOpen(false)}
                className="p-1.5 bg-[#1a1d23] hover:bg-[#23262c] text-[#8a8e97] hover:text-white rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveAdmin} className="flex-1 overflow-y-auto p-5 space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="text-[10px] uppercase font-bold text-[#8a8e97] block mb-1">
                    অ্যাডমিনের নাম *
                  </label>
                  <input
                    type="text"
                    required
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="যেমন: Rahim Deposit Officer"
                    className="w-full bg-[#0e1013] border border-[#23262c] rounded-xl px-4 py-2.5 text-xs text-white outline-none focus:border-[#ffb82e]"
                  />
                </div>
                <div>
                  <label className="text-[10px] uppercase font-bold text-[#8a8e97] block mb-1">
                    নোট / দায়িত্ব
                  </label>
                  <input
                    type="text"
                    value={formNotes}
                    onChange={(e) => setFormNotes(e.target.value)}
                    placeholder="যেমন: Night shift support"
                    className="w-full bg-[#0e1013] border border-[#23262c] rounded-xl px-4 py-2.5 text-xs text-white outline-none focus:border-[#ffb82e]"
                  />
                </div>
              </div>

              {/* Allowed Gateways */}
              <div className="bg-[#0e1013] border border-[#23262c] rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs font-bold text-white">অনুমোদিত পেমেন্ট গেটওয়ে:</span>
                <div className="flex items-center gap-4">
                  <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-[#ff8ac4]">
                    <input
                      type="checkbox"
                      checked={formGateways.bkash}
                      onChange={(e) => setFormGateways((p) => ({ ...p, bkash: e.target.checked }))}
                      className="w-4 h-4 accent-[#b30068]"
                    />
                    bKash Access
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-[#ff9387]">
                    <input
                      type="checkbox"
                      checked={formGateways.nagad}
                      onChange={(e) => setFormGateways((p) => ({ ...p, nagad: e.target.checked }))}
                      className="w-4 h-4 accent-[#e74738]"
                    />
                    Nagad Access
                  </label>
                </div>
              </div>

              {/* Quick Presets */}
              <div className="space-y-2">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <span className="text-xs font-bold text-[#8a8e97]">দ্রুত প্রিসেট (Presets):</span>
                  <div className="flex gap-2 text-[11px]">
                    <button
                      type="button"
                      onClick={() => toggleAllPerms(true)}
                      className="text-[#28a909] font-bold hover:underline"
                    >
                      সবগুলো সিলেক্ট
                    </button>
                    <span className="text-[#23262c]">|</span>
                    <button
                      type="button"
                      onClick={() => toggleAllPerms(false)}
                      className="text-[#e5322d] font-bold hover:underline"
                    >
                      সবগুলো আনচেক
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {PRESETS.map((pr) => (
                    <button
                      key={pr.name}
                      type="button"
                      onClick={() => applyPreset(pr.perms)}
                      className="px-3 py-1.5 bg-[#1a1d23] hover:bg-[#23262c] border border-[#23262c] rounded-lg text-[11px] font-bold text-[#3ea6ff] transition"
                    >
                      {pr.name}
                    </button>
                  ))}
                </div>
              </div>

              {/* Granular Permission Groups */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {PERMISSION_GROUPS.map((grp) => (
                  <div key={grp.title} className="bg-[#0e1013] border border-[#23262c] rounded-xl p-3.5 space-y-2.5">
                    <h4 className="text-xs font-extrabold text-[#ffb82e] border-b border-[#23262c] pb-2">
                      {grp.title}
                    </h4>
                    <div className="space-y-2">
                      {grp.items.map((item) => (
                        <label
                          key={item.key}
                          className="flex items-start gap-2.5 cursor-pointer hover:bg-[#1a1d23]/50 p-1.5 rounded-lg transition"
                        >
                          <input
                            type="checkbox"
                            checked={formPerms[item.key] === true}
                            onChange={(e) =>
                              setFormPerms((prev) => ({ ...prev, [item.key]: e.target.checked }))
                            }
                            className="w-4 h-4 mt-0.5 accent-[#28a909] flex-shrink-0"
                          />
                          <div>
                            <span className="text-xs font-bold text-white block leading-tight">
                              {item.label}
                            </span>
                            <span className="text-[10px] text-[#8a8e97]">{item.desc}</span>
                          </div>
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              <div className="pt-3 border-t border-[#23262c] flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setEditorOpen(false)}
                  className="px-4 py-2.5 bg-[#1a1d23] hover:bg-[#23262c] text-[#8a8e97] rounded-xl text-xs font-bold"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={savingAdmin}
                  className="px-5 py-2.5 bg-[#28a909] hover:bg-[#1f8806] text-white rounded-xl text-xs font-extrabold flex items-center gap-1.5 disabled:opacity-60"
                >
                  <Check className="w-4 h-4" />
                  {savingAdmin
                    ? 'প্রক্রিয়াকরণ...'
                    : editingAdmin
                    ? 'পারমিশন সেভ করুন'
                    : 'অ্যাডমিন তৈরি ও কী জেনারেট'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ONE-TIME LOGIN KEY MODAL */}
      {revealedKeyInfo.open && (
        <div className="fixed inset-0 bg-black/85 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#13151a] border border-[#28a909] rounded-2xl w-full max-w-md p-6 text-center space-y-4 shadow-2xl">
            <div className="w-14 h-14 mx-auto rounded-full bg-[rgba(40,169,9,0.18)] text-[#28a909] flex items-center justify-center">
              <Key className="w-7 h-7" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-white">
                {revealedKeyInfo.isNew ? 'নতুন অ্যাডমিন কী তৈরি হয়েছে!' : 'নতুন লগইন কী রিজেনারেট হয়েছে!'}
              </h3>
              <p className="text-xs text-[#8a8e97] mt-1">
                অ্যাডমিন: <strong className="text-white">{revealedKeyInfo.adminName}</strong>
              </p>
            </div>

            <div className="bg-[#0e1013] border border-[#28a909]/40 rounded-xl p-4 space-y-2">
              <span className="text-[10px] uppercase font-bold text-[#8a8e97] block">
                Unique Admin Login Key
              </span>
              <div className="text-lg font-mono font-black text-[#28a909] tracking-wider select-all">
                {revealedKeyInfo.plainKey}
              </div>
              <button
                onClick={() => copyToClipboard(revealedKeyInfo.plainKey, 'ইউনিক অ্যাডমিন কী কপি হয়েছে!')}
                className="w-full py-2 bg-[#28a909] hover:bg-[#1f8806] text-white rounded-lg text-xs font-extrabold flex items-center justify-center gap-1.5 transition mt-2"
              >
                <Copy className="w-3.5 h-3.5" /> লগইন কী কপি করুন
              </button>
            </div>

            <div className="bg-[rgba(255,184,46,0.1)] border border-[#ffb82e]/30 rounded-xl p-3 text-[11px] text-[#ffb82e] flex items-start gap-2 text-left">
              <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
              <span>
                নিরাপত্তার জন্য এই পূর্ণ লগইন কী আর কখনো প্রদর্শিত হবে না। অ্যাডমিনকে দেওয়ার আগে এটি কপি করে সংরক্ষণ করুন।
              </span>
            </div>

            <button
              onClick={() => setRevealedKeyInfo((p) => ({ ...p, open: false, plainKey: '' }))}
              className="w-full py-2.5 bg-[#1a1d23] hover:bg-[#23262c] text-white rounded-xl text-xs font-bold"
            >
              বন্ধ করুন
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
