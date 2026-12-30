import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Crown,
  Edit3,
  Flag,
  Loader2,
  LogOut,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db } from '../firebase';
import {
  CONTINENTS,
  INTENTIONS,
  LIMITS,
  type Continent,
  type GoldTier,
  type Intention,
  type PrivateAccountDoc,
  type PublicProfileDoc,
  type ReportDoc,
  type ReportStatus,
  type VerificationRequestDoc,
} from '../types';
import { AvatarPortrait } from './AvatarPortrait';

const ADMIN_EMAIL = 'ashwinsharoof01@gmail.com';

interface AdminPageProps {
  authUser: User | null;
  onSignInGoogle: () => Promise<void>;
  onExitAdmin: () => void;
}

type AdminTab = 'users' | 'reports' | 'verifications';

function getTimestampMs(raw: unknown): number {
  if (!raw) return 0;
  if (typeof raw === 'object' && raw !== null && 'toMillis' in raw) {
    const fn = (raw as { toMillis?: unknown }).toMillis;
    if (typeof fn === 'function') return fn.call(raw) as number;
  }
  if (typeof raw === 'string' || typeof raw === 'number') {
    const parsed = new Date(raw).getTime();
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  return 0;
}

function formatAccountAge(createdAt: unknown): string {
  const ms = getTimestampMs(createdAt);
  if (!ms) return 'New';
  const diffDays = Math.max(0, Math.floor((Date.now() - ms) / 86400000));
  const months = Math.floor(diffDays / 30);
  if (months < 1) {
    return diffDays <= 1 ? '0 mo (Today)' : `0 mo (${diffDays}d old)`;
  }
  if (months < 12) {
    return `${months} ${months === 1 ? 'month' : 'months'} old`;
  }
  const years = Math.floor(months / 12);
  const rem = months % 12;
  return rem > 0 ? `${years}y ${rem}m old` : `${years} ${years === 1 ? 'year' : 'years'} old`;
}

function formatPlanLabel(tier: GoldTier | undefined): string {
  if (!tier || tier === 'free') return 'Free';
  if (tier === 'yearly_7999') return 'Plus · Yearly';
  if (tier === 'monthly_699' || tier === 'monthly_999') return 'Plus · Monthly';
  return 'Plus · Weekly';
}

function formatDateShort(raw: unknown): string {
  const ms = getTimestampMs(raw);
  if (!ms) return '—';
  return new Date(ms).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function AdminPage({ authUser, onSignInGoogle, onExitAdmin }: AdminPageProps) {
  const [adminStatus, setAdminStatus] = useState<{
    loading: boolean;
    configured: boolean;
    claimed: boolean;
  }>({ loading: true, configured: false, claimed: false });
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [adminUsername, setAdminUsername] = useState('admin');
  const [usernameInput, setUsernameInput] = useState('admin');
  const [passwordInput, setPasswordInput] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [tab, setTab] = useState<AdminTab>('users');
  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [publicUsers, setPublicUsers] = useState<PublicProfileDoc[]>([]);
  const [privateAccounts, setPrivateAccounts] = useState<Record<string, PrivateAccountDoc>>({});
  const [reports, setReports] = useState<ReportDoc[]>([]);
  const [verifications, setVerifications] = useState<VerificationRequestDoc[]>([]);

  const [searchQuery, setSearchQuery] = useState('');
  const [reportFilter, setReportFilter] = useState<'all' | ReportStatus>('all');
  const [editingUser, setEditingUser] = useState<PublicProfileDoc | null>(null);
  const [editDraft, setEditDraft] = useState<{
    displayName: string;
    age: number;
    city: string;
    country: string;
    continent: Continent;
    bio: string;
    intention: Intention;
    verified: boolean;
    isPublic: boolean;
    goldTier: GoldTier;
  } | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [confirmDeleteUser, setConfirmDeleteUser] = useState<PublicProfileDoc | null>(null);
  const [deletingUser, setDeletingUser] = useState(false);
  const [busyActionId, setBusyActionId] = useState<string | null>(null);

  const isAdminGoogleAccount =
    Boolean(authUser?.email) &&
    authUser?.email?.toLowerCase() === ADMIN_EMAIL &&
    authUser?.emailVerified === true;

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3200);
  }, []);

  useEffect(() => {
    let active = true;
    fetch('/api/admin/status')
      .then((res) => res.json())
      .then((data: { configured?: boolean; claimed?: boolean }) => {
        if (!active) return;
        setAdminStatus({
          loading: false,
          configured: Boolean(data.configured),
          claimed: Boolean(data.claimed),
        });
      })
      .catch(() => {
        if (active) {
          setAdminStatus({ loading: false, configured: false, claimed: false });
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const loadAdminData = useCallback(async () => {
    if (!adminToken || !isAdminGoogleAccount) return;
    setLoadingData(true);
    setDataError(null);
    try {
      const [pubSnap, privSnap, repSnap, verSnap] = await Promise.all([
        getDocs(query(collection(db, 'users_public'), limit(250))),
        getDocs(query(collection(db, 'users_private'), limit(250))),
        getDocs(query(collection(db, 'reports'), limit(250))),
        getDocs(query(collection(db, 'verification_requests'), limit(250))),
      ]);

      const pubs = pubSnap.docs.map((d) => d.data() as PublicProfileDoc);
      pubs.sort((a, b) => getTimestampMs(b.createdAt) - getTimestampMs(a.createdAt));

      const privMap: Record<string, PrivateAccountDoc> = {};
      privSnap.docs.forEach((d) => {
        privMap[d.id] = d.data() as PrivateAccountDoc;
      });

      const reps = repSnap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as ReportDoc),
      }));
      reps.sort((a, b) => getTimestampMs(b.createdAt) - getTimestampMs(a.createdAt));

      const vers = verSnap.docs.map((d) => d.data() as VerificationRequestDoc);
      vers.sort((a, b) => getTimestampMs(b.submittedAt) - getTimestampMs(a.submittedAt));

      setPublicUsers(pubs);
      setPrivateAccounts(privMap);
      setReports(reps);
      setVerifications(vers);
    } catch (err) {
      setDataError(
        err instanceof Error
          ? err.message
          : 'Could not load admin data. Make sure the latest Firestore rules are deployed.',
      );
    } finally {
      setLoadingData(false);
    }
  }, [adminToken, isAdminGoogleAccount]);

  useEffect(() => {
    if (adminToken && isAdminGoogleAccount) {
      void loadAdminData();
    }
  }, [adminToken, isAdminGoogleAccount, loadAdminData]);

  const needsSetup = !adminStatus.loading && !adminStatus.configured && !adminStatus.claimed;

  const handleAdminAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (needsSetup && passwordInput !== confirmPassword) {
      setAuthError('Passwords do not match.');
      return;
    }
    setAuthSubmitting(true);
    try {
      const endpoint = needsSetup ? '/api/admin/setup' : '/api/admin/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: usernameInput.trim(),
          password: passwordInput,
        }),
      });
      const data = (await res.json()) as { token?: string; username?: string; error?: string };
      if (!res.ok || !data.token) {
        throw new Error(data.error || 'Authentication failed.');
      }
      setAdminToken(data.token);
      setAdminUsername(data.username || usernameInput.trim());
      setAdminStatus((prev) => ({ ...prev, claimed: true }));
      setPasswordInput('');
      setConfirmPassword('');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleAdminLogout = async () => {
    if (adminToken) {
      await fetch('/api/admin/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
      }).catch(() => {});
    }
    setAdminToken(null);
    setPublicUsers([]);
    setPrivateAccounts({});
    setReports([]);
    setVerifications([]);
  };

  const openEditUser = (u: PublicProfileDoc) => {
    const priv = privateAccounts[u.userId];
    setEditingUser(u);
    setEditDraft({
      displayName: u.displayName,
      age: u.age,
      city: u.city,
      country: u.country,
      continent: u.continent,
      bio: u.bio || '',
      intention: u.intention,
      verified: Boolean(u.verified),
      isPublic: Boolean(u.isPublic),
      goldTier: priv?.goldTier || 'free',
    });
  };

  const handleSaveEditUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser || !editDraft) return;
    setSavingEdit(true);
    try {
      const uid = editingUser.userId;
      await updateDoc(doc(db, 'users_public', uid), {
        userId: uid,
        displayName: editDraft.displayName.trim().slice(0, LIMITS.displayNameMax) || editingUser.displayName,
        age: Math.max(LIMITS.ageMin, Math.min(LIMITS.ageMax, Math.round(Number(editDraft.age) || 18))),
        city: editDraft.city.trim().slice(0, LIMITS.cityMax) || editingUser.city,
        country: editDraft.country.trim().slice(0, LIMITS.countryMax) || editingUser.country,
        continent: editDraft.continent,
        bio: editDraft.bio.trim().slice(0, LIMITS.bioMax),
        intention: editDraft.intention,
        verified: editDraft.verified,
        isPublic: editDraft.isPublic,
        updatedAt: serverTimestamp(),
      });

      const currentPriv = privateAccounts[uid];
      if (currentPriv && currentPriv.goldTier !== editDraft.goldTier) {
        const durationDays =
          editDraft.goldTier === 'yearly_7999'
            ? 365
            : editDraft.goldTier === 'monthly_699' || editDraft.goldTier === 'monthly_999'
              ? 30
              : editDraft.goldTier === 'free'
                ? 0
                : 7;
        const nextExpires =
          durationDays > 0
            ? new Date(Date.now() + durationDays * 86400000).toISOString()
            : '';
        await updateDoc(doc(db, 'users_private', uid), {
          goldTier: editDraft.goldTier,
          goldExpiresAt: nextExpires,
          worldwidePassActive: editDraft.goldTier !== 'free',
          updatedAt: serverTimestamp(),
        });
        setPrivateAccounts((prev) => ({
          ...prev,
          [uid]: {
            ...currentPriv,
            goldTier: editDraft.goldTier,
            goldExpiresAt: nextExpires,
            worldwidePassActive: editDraft.goldTier !== 'free',
          },
        }));
      }

      setPublicUsers((prev) =>
        prev.map((p) =>
          p.userId === uid
            ? {
                ...p,
                displayName: editDraft.displayName.trim() || p.displayName,
                age: Math.max(18, Math.min(99, Math.round(Number(editDraft.age) || 18))),
                city: editDraft.city.trim() || p.city,
                country: editDraft.country.trim() || p.country,
                continent: editDraft.continent,
                bio: editDraft.bio.trim(),
                intention: editDraft.intention,
                verified: editDraft.verified,
                isPublic: editDraft.isPublic,
              }
            : p,
        ),
      );
      setEditingUser(null);
      setEditDraft(null);
      showToast('Profile updated');
    } catch (err) {
      setDataError(err instanceof Error ? err.message : 'Could not update user profile.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteUser = async () => {
    if (!confirmDeleteUser) return;
    setDeletingUser(true);
    const uid = confirmDeleteUser.userId;
    try {
      await Promise.allSettled([
        deleteDoc(doc(db, 'daily_statuses', uid)),
        deleteDoc(doc(db, 'live_plans', uid)),
        deleteDoc(doc(db, 'verification_requests', uid)),
      ]);
      await deleteDoc(doc(db, 'users_public', uid));
      setPublicUsers((prev) => prev.filter((u) => u.userId !== uid));
      setVerifications((prev) => prev.filter((v) => v.userId !== uid));
      setConfirmDeleteUser(null);
      showToast(`Deleted ${confirmDeleteUser.displayName}'s profile`);
    } catch (err) {
      setDataError(err instanceof Error ? err.message : 'Could not delete user profile.');
    } finally {
      setDeletingUser(false);
    }
  };

  const handleUpdateReportStatus = async (report: ReportDoc, nextStatus: ReportStatus) => {
    if (!report.id) return;
    setBusyActionId(report.id);
    try {
      await updateDoc(doc(db, 'reports', report.id), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      setReports((prev) =>
        prev.map((r) => (r.id === report.id ? { ...r, status: nextStatus } : r)),
      );
      showToast(`Report marked ${nextStatus}`);
    } catch (err) {
      setDataError(err instanceof Error ? err.message : 'Could not update report status.');
    } finally {
      setBusyActionId(null);
    }
  };

  const handleReviewVerification = async (
    req: VerificationRequestDoc,
    decision: 'verified' | 'rejected',
  ) => {
    setBusyActionId(req.userId);
    try {
      await updateDoc(doc(db, 'verification_requests', req.userId), {
        status: decision,
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'users_public', req.userId), {
        userId: req.userId,
        verified: decision === 'verified',
        updatedAt: serverTimestamp(),
      });
      setVerifications((prev) =>
        prev.map((v) => (v.userId === req.userId ? { ...v, status: decision } : v)),
      );
      setPublicUsers((prev) =>
        prev.map((u) => (u.userId === req.userId ? { ...u, verified: decision === 'verified' } : u)),
      );
      showToast(decision === 'verified' ? 'User approved & verified' : 'Verification rejected');
    } catch (err) {
      setDataError(err instanceof Error ? err.message : 'Could not update verification status.');
    } finally {
      setBusyActionId(null);
    }
  };

  const reportsByUserId = useMemo(() => {
    const map: Record<string, ReportDoc[]> = {};
    for (const r of reports) {
      if (!map[r.reportedUid]) map[r.reportedUid] = [];
      map[r.reportedUid].push(r);
    }
    return map;
  }, [reports]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return publicUsers;
    return publicUsers.filter((u) => {
      const priv = privateAccounts[u.userId];
      const plan = formatPlanLabel(priv?.goldTier).toLowerCase();
      return (
        u.displayName.toLowerCase().includes(q) ||
        u.city.toLowerCase().includes(q) ||
        u.country.toLowerCase().includes(q) ||
        (priv?.email || '').toLowerCase().includes(q) ||
        plan.includes(q)
      );
    });
  }, [publicUsers, privateAccounts, searchQuery]);

  const filteredReports = useMemo(() => {
    if (reportFilter === 'all') return reports;
    return reports.filter((r) => r.status === reportFilter);
  }, [reports, reportFilter]);

  const plusCount = useMemo(
    () =>
      Object.values(privateAccounts).filter((p) => p.goldTier && p.goldTier !== 'free').length,
    [privateAccounts],
  );
  const openReportCount = useMemo(
    () => reports.filter((r) => r.status === 'open').length,
    [reports],
  );
  const pendingVerificationCount = useMemo(
    () => verifications.filter((v) => v.status === 'pending').length,
    [verifications],
  );

  // Admin Login / First-time Setup Gate
  if (!adminToken) {
    return (
      <div className="min-h-screen bg-[#0c0412] text-[#f5f2fa] flex items-center justify-center p-4">
        <div className="w-full max-w-md glass-panel rounded-3xl p-6 sm:p-8 space-y-6">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-rose-300 text-xs font-semibold">
                <ShieldCheck className="w-4 h-4" />
                <span>Cupid Admin Console</span>
              </div>
              <h1 className="font-display text-2xl font-bold text-white">
                {adminStatus.loading
                  ? 'Checking status…'
                  : needsSetup
                    ? 'Set up admin login'
                    : 'Admin sign in'}
              </h1>
              <p className="text-xs text-[#a199b5] leading-relaxed">
                {needsSetup
                  ? 'Create the admin username and password for this preview instance.'
                  : 'Enter your admin username and password to manage users, reports, and verifications.'}
              </p>
            </div>
            <button
              type="button"
              onClick={onExitAdmin}
              className="min-h-[38px] px-3 rounded-xl bg-white/6 hover:bg-white/12 text-xs text-[#c7badb] inline-flex items-center gap-1 shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>App</span>
            </button>
          </div>

          {!adminStatus.loading && (
            <form onSubmit={handleAdminAuth} className="space-y-4">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#d8d1e6]">Username</span>
                <input
                  type="text"
                  autoComplete="username"
                  value={usernameInput}
                  onChange={(e) => setUsernameInput(e.target.value)}
                  className="w-full min-h-[46px] rounded-xl bg-white/5 border border-white/12 px-3.5 text-sm text-white focus:outline-none focus:border-rose-400/60"
                  placeholder="admin"
                  required
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#d8d1e6]">Password</span>
                <input
                  type="password"
                  autoComplete={needsSetup ? 'new-password' : 'current-password'}
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  className="w-full min-h-[46px] rounded-xl bg-white/5 border border-white/12 px-3.5 text-sm text-white focus:outline-none focus:border-rose-400/60"
                  placeholder="Enter password"
                  required
                />
              </label>

              {needsSetup && (
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-[#d8d1e6]">Confirm password</span>
                  <input
                    type="password"
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full min-h-[46px] rounded-xl bg-white/5 border border-white/12 px-3.5 text-sm text-white focus:outline-none focus:border-rose-400/60"
                    placeholder="Re-enter password"
                    required
                  />
                </label>
              )}

              {authError && (
                <p className="text-xs text-rose-300 bg-rose-500/12 border border-rose-500/30 rounded-xl px-3.5 py-2.5">
                  {authError}
                </p>
              )}

              <button
                type="submit"
                disabled={authSubmitting}
                className="rose-violet-gradient w-full min-h-[48px] rounded-2xl text-sm font-semibold text-white inline-flex items-center justify-center gap-2 hover:opacity-95 disabled:opacity-60"
              >
                {authSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{needsSetup ? 'Claim admin login' : 'Sign in to Admin'}</span>
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  // Secondary check: database rules require the verified admin Google account
  if (!isAdminGoogleAccount) {
    return (
      <div className="min-h-screen bg-[#0c0412] text-[#f5f2fa] flex items-center justify-center p-4">
        <div className="w-full max-w-md glass-panel rounded-3xl p-6 sm:p-8 space-y-5 text-center">
          <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-400/35 flex items-center justify-center text-amber-300 mx-auto">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h1 className="font-display text-xl font-bold text-white">
              Connect admin Google account
            </h1>
            <p className="text-xs text-[#a199b5] leading-relaxed">
              Admin session unlocked for <span className="text-white">{adminUsername}</span>. To read and manage user records in the database, please sign in with <span className="text-white">{ADMIN_EMAIL}</span>.
            </p>
          </div>
          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              onClick={() => void onSignInGoogle()}
              className="rose-violet-gradient min-h-[46px] rounded-2xl text-sm font-semibold text-white"
            >
              Sign in with Google
            </button>
            <button
              type="button"
              onClick={onExitAdmin}
              className="min-h-[42px] rounded-2xl bg-white/8 hover:bg-white/14 text-xs font-medium text-[#d8d1e6]"
            >
              Back to app
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0c0412] text-[#f5f2fa]">
      <header className="sticky top-0 z-30 bg-[#0c0412]/90 backdrop-blur-xl border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl rose-violet-gradient flex items-center justify-center text-white shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="font-display text-base sm:text-lg font-bold text-white truncate">
                Cupid Admin
              </h1>
              <p className="text-[11px] text-[#a199b5] truncate">
                Signed in as {adminUsername}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void loadAdminData()}
              disabled={loadingData}
              className="min-h-[38px] px-3 rounded-xl bg-white/8 hover:bg-white/14 text-xs font-medium text-white inline-flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <button
              type="button"
              onClick={onExitAdmin}
              className="min-h-[38px] px-3 rounded-xl bg-white/8 hover:bg-white/14 text-xs font-medium text-[#d8d1e6] inline-flex items-center gap-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Back to App</span>
            </button>
            <button
              type="button"
              onClick={() => void handleAdminLogout()}
              aria-label="Sign out admin"
              className="min-h-[38px] min-w-[38px] rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-200 flex items-center justify-center"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {dataError && (
          <div className="rounded-2xl bg-rose-500/12 border border-rose-400/30 px-4 py-3 text-xs text-rose-200 flex items-center justify-between gap-3">
            <span>{dataError}</span>
            <button type="button" onClick={() => setDataError(null)} className="shrink-0">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* KPI Summary */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="glass-panel rounded-2xl p-4 space-y-1">
            <p className="text-xs text-[#a199b5] flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-violet-300" />
              <span>Total users</span>
            </p>
            <p className="font-display text-2xl font-bold text-white tabular-nums">
              {publicUsers.length}
            </p>
          </div>
          <div className="glass-panel rounded-2xl p-4 space-y-1">
            <p className="text-xs text-[#a199b5] flex items-center gap-1.5">
              <Crown className="w-3.5 h-3.5 text-amber-300" />
              <span>Plus subscribers</span>
            </p>
            <p className="font-display text-2xl font-bold text-white tabular-nums">
              {plusCount}
            </p>
          </div>
          <div className="glass-panel rounded-2xl p-4 space-y-1">
            <p className="text-xs text-[#a199b5] flex items-center gap-1.5">
              <Flag className="w-3.5 h-3.5 text-rose-300" />
              <span>Open reports</span>
            </p>
            <p className="font-display text-2xl font-bold text-white tabular-nums">
              {openReportCount}
            </p>
          </div>
          <div className="glass-panel rounded-2xl p-4 space-y-1">
            <p className="text-xs text-[#a199b5] flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-300" />
              <span>Pending reviews</span>
            </p>
            <p className="font-display text-2xl font-bold text-white tabular-nums">
              {pendingVerificationCount}
            </p>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 bg-white/5 p-1 rounded-2xl border border-white/10">
            {(
              [
                { id: 'users' as const, label: `Users (${publicUsers.length})` },
                { id: 'reports' as const, label: `Reports (${reports.length})` },
                { id: 'verifications' as const, label: `Verifications (${verifications.length})` },
              ]
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`min-h-[38px] px-4 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                  tab === item.id
                    ? 'rose-violet-gradient text-white'
                    : 'text-[#b5a7c8] hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {tab === 'users' && (
            <label className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-[#8e82a3] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search name, email, city, plan…"
                className="w-full min-h-[40px] rounded-xl bg-white/5 border border-white/10 pl-9 pr-3 text-xs text-white placeholder:text-[#766d8c] focus:outline-none focus:border-rose-400/60"
              />
            </label>
          )}

          {tab === 'reports' && (
            <div className="flex items-center gap-1.5">
              {(['all', 'open', 'reviewed', 'dismissed'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setReportFilter(status)}
                  className={`min-h-[34px] px-3 rounded-xl text-xs font-medium capitalize border transition-colors ${
                    reportFilter === status
                      ? 'bg-rose-500/20 border-rose-400/50 text-white'
                      : 'bg-white/4 border-white/10 text-[#a199b5] hover:text-white'
                  }`}
                >
                  {status}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Users Tab */}
        {tab === 'users' && (
          <div className="space-y-3">
            {loadingData && publicUsers.length === 0 ? (
              <div className="glass-panel rounded-3xl p-10 text-center text-sm text-[#a199b5]">
                Loading users…
              </div>
            ) : filteredUsers.length === 0 ? (
              <div className="glass-panel rounded-3xl p-10 text-center text-sm text-[#a199b5]">
                No matching user profiles found.
              </div>
            ) : (
              filteredUsers.map((u) => {
                const priv = privateAccounts[u.userId];
                const userReports = reportsByUserId[u.userId] || [];
                const latestReport = userReports[0];
                const isPlus = priv?.goldTier && priv.goldTier !== 'free';

                return (
                  <div
                    key={u.userId}
                    className="glass-panel rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                  >
                    <div className="flex items-start gap-3.5 min-w-0 flex-1">
                      <AvatarPortrait
                        src={u.photoUrl}
                        alt={u.displayName}
                        initials={u.displayName.slice(0, 2).toUpperCase()}
                        fallbackGradient="linear-gradient(135deg, #4b1d3d, #241335)"
                        className="w-14 h-14 rounded-2xl shrink-0"
                        showMonogramSize="sm"
                      />
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-display font-bold text-base text-white">
                            {u.displayName}, {u.age}
                          </h3>
                          {u.verified && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-300">
                              <ShieldCheck className="w-3.5 h-3.5" />
                              <span>Verified</span>
                            </span>
                          )}
                          <span
                            className={`text-[11px] font-semibold px-2 py-0.5 rounded-lg ${
                              isPlus
                                ? 'bg-amber-500/18 text-amber-200 border border-amber-400/30'
                                : 'bg-white/6 text-[#b5a7c8] border border-white/10'
                            }`}
                          >
                            {formatPlanLabel(priv?.goldTier)}
                          </span>
                          {!u.isPublic && (
                            <span className="text-[11px] text-[#9286a8]">Hidden</span>
                          )}
                        </div>

                        <p className="text-xs text-[#b5a7c8] break-words">
                          {[
                            u.city && u.country ? `${u.city}, ${u.country}` : u.country || u.city,
                            priv?.email || 'No email record',
                            formatAccountAge(priv?.createdAt || u.createdAt),
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>

                        {priv && (
                          <p className="text-[11px] text-[#8e82a3] tabular-nums">
                            Likes: {priv.goldTier !== 'free' ? 'Unlimited' : priv.likesRemaining} · Boosts: {priv.boostsRemaining} · Reveals: {priv.goldTier !== 'free' ? 'All' : priv.revealsRemaining}
                            {priv.goldExpiresAt ? ` · Plan ends ${formatDateShort(priv.goldExpiresAt)}` : ''}
                          </p>
                        )}

                        {u.bio && (
                          <p className="text-xs text-[#d8d1e6] line-clamp-2">{u.bio}</p>
                        )}

                        {latestReport && (
                          <div className="mt-2 rounded-xl bg-rose-500/10 border border-rose-400/25 px-3 py-2 text-xs text-rose-100 space-y-0.5">
                            <p className="font-semibold flex items-center gap-1.5">
                              <Flag className="w-3 h-3 text-rose-300" />
                              <span>
                                {userReports.length} {userReports.length === 1 ? 'report' : 'reports'} · Latest: {latestReport.reason}
                              </span>
                            </p>
                            <p className="text-rose-100/85">“{latestReport.comment}”</p>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 self-end lg:self-center">
                      <button
                        type="button"
                        onClick={() => openEditUser(u)}
                        className="min-h-[40px] px-3.5 rounded-xl bg-white/10 hover:bg-white/16 text-xs font-medium text-white inline-flex items-center gap-1.5"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteUser(u)}
                        className="min-h-[40px] px-3.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/30 text-xs font-medium text-rose-200 inline-flex items-center gap-1.5"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete</span>
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* Reports Tab */}
        {tab === 'reports' && (
          <div className="space-y-3">
            {filteredReports.length === 0 ? (
              <div className="glass-panel rounded-3xl p-10 text-center text-sm text-[#a199b5]">
                No reports match this filter.
              </div>
            ) : (
              filteredReports.map((report) => {
                const targetProfile = publicUsers.find((u) => u.userId === report.reportedUid);
                const busy = busyActionId === report.id;
                return (
                  <div
                    key={report.id}
                    className="glass-panel rounded-2xl p-5 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-display font-bold text-base text-white">
                            {report.reportedName}
                          </span>
                          <span className="text-xs text-rose-300 font-medium">
                            {report.reason}
                          </span>
                          <span
                            className={`text-[11px] capitalize font-semibold px-2 py-0.5 rounded-lg ${
                              report.status === 'open'
                                ? 'bg-rose-500/18 text-rose-200 border border-rose-400/30'
                                : report.status === 'reviewed'
                                  ? 'bg-emerald-500/18 text-emerald-200 border border-emerald-400/30'
                                  : 'bg-white/8 text-[#b5a7c8] border border-white/10'
                            }`}
                          >
                            {report.status}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#8e82a3]">
                          Reported by {report.reporterName} · {formatDateShort(report.createdAt)}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {report.status !== 'reviewed' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleUpdateReportStatus(report, 'reviewed')}
                            className="min-h-[36px] px-3 rounded-xl bg-emerald-500/18 hover:bg-emerald-500/28 text-xs font-medium text-emerald-200"
                          >
                            Mark reviewed
                          </button>
                        )}
                        {report.status !== 'dismissed' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleUpdateReportStatus(report, 'dismissed')}
                            className="min-h-[36px] px-3 rounded-xl bg-white/8 hover:bg-white/14 text-xs font-medium text-[#d8d1e6]"
                          >
                            Dismiss
                          </button>
                        )}
                        {targetProfile && (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteUser(targetProfile)}
                            className="min-h-[36px] px-3 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-xs font-medium text-rose-200"
                          >
                            Delete profile
                          </button>
                        )}
                      </div>
                    </div>

                    <p className="text-sm text-[#e6e0f0] bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5">
                      “{report.comment}”
                    </p>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* Verifications Tab */}
        {tab === 'verifications' && (
          <div className="space-y-3">
            {verifications.length === 0 ? (
              <div className="glass-panel rounded-3xl p-10 text-center text-sm text-[#a199b5]">
                No verification submissions yet.
              </div>
            ) : (
              verifications.map((req) => {
                const profile = publicUsers.find((u) => u.userId === req.userId);
                const busy = busyActionId === req.userId;
                return (
                  <div key={req.userId} className="glass-panel rounded-2xl p-5 space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-display font-bold text-base text-white">
                            {profile ? `${profile.displayName}, ${profile.age}` : req.userId}
                          </h3>
                          <span
                            className={`text-[11px] capitalize font-semibold px-2 py-0.5 rounded-lg ${
                              req.status === 'verified'
                                ? 'bg-emerald-500/18 text-emerald-200 border border-emerald-400/30'
                                : req.status === 'rejected'
                                  ? 'bg-rose-500/18 text-rose-200 border border-rose-400/30'
                                  : 'bg-amber-500/18 text-amber-200 border border-amber-400/30'
                            }`}
                          >
                            {req.status}
                          </span>
                          {req.aiConfidence !== undefined && (
                            <span className="text-xs font-semibold text-white/85 tabular-nums">
                              AI {req.aiConfidence}%
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#a199b5]">
                          Selfie: {req.selfieFileName} · Passport: {req.passportFileName}
                          {req.passportLast4 ? ` (••${req.passportLast4})` : ''}
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        {req.status !== 'verified' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleReviewVerification(req, 'verified')}
                            className="min-h-[38px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white inline-flex items-center gap-1.5"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Approve</span>
                          </button>
                        )}
                        {req.status !== 'rejected' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleReviewVerification(req, 'rejected')}
                            className="min-h-[38px] px-3.5 rounded-xl bg-rose-500/18 hover:bg-rose-500/28 border border-rose-400/30 text-xs font-semibold text-rose-200 inline-flex items-center gap-1.5"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>Reject</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {req.aiSummary && (
                      <p className="text-xs text-[#d8d1e6] bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5">
                        {req.aiSummary}
                      </p>
                    )}

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                      {[
                        { label: 'Passport valid', ok: req.aiPassportValid },
                        { label: 'Selfie clear', ok: req.aiSelfieValid },
                        { label: 'Face match', ok: req.aiFaceMatch },
                        { label: 'Details match', ok: req.aiDetailsMatch },
                      ].map((check) => (
                        <div
                          key={check.label}
                          className="rounded-xl bg-white/4 border border-white/8 px-3 py-2 flex items-center justify-between gap-2"
                        >
                          <span className="text-[#b5a7c8]">{check.label}</span>
                          <span
                            className={
                              check.ok === undefined
                                ? 'text-[#8e82a3]'
                                : check.ok
                                  ? 'text-emerald-300 font-semibold'
                                  : 'text-rose-300 font-semibold'
                            }
                          >
                            {check.ok === undefined ? '—' : check.ok ? 'Pass' : 'Fail'}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </main>

      {/* Edit User Modal */}
      {editingUser && editDraft && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => !savingEdit && setEditingUser(null)}
        >
          <form
            onSubmit={handleSaveEditUser}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg glass-panel rounded-3xl max-h-[90vh] overflow-y-auto p-6 space-y-4"
          >
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display text-lg font-bold text-white">
                Edit {editingUser.displayName}
              </h2>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="min-h-[36px] min-w-[36px] rounded-xl flex items-center justify-center text-[#a199b5] hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-xs text-[#b5a7c8]">Display name</span>
                <input
                  type="text"
                  value={editDraft.displayName}
                  onChange={(e) => setEditDraft({ ...editDraft, displayName: e.target.value })}
                  className="w-full min-h-[42px] rounded-xl bg-white/5 border border-white/12 px-3 text-sm text-white"
                  required
                />
              </label>
              <label className="space-y-1">
                <span className="text-xs text-[#b5a7c8]">Age</span>
                <input
                  type="number"
                  min={18}
                  max={99}
                  value={editDraft.age}
                  onChange={(e) => setEditDraft({ ...editDraft, age: Number(e.target.value) })}
                  className="w-full min-h-[42px] rounded-xl bg-white/5 border border-white/12 px-3 text-sm text-white"
                  required
                />
              </label>
              <label className="space-y-1">
                <span className="text-xs text-[#b5a7c8]">City</span>
                <input
                  type="text"
                  value={editDraft.city}
                  onChange={(e) => setEditDraft({ ...editDraft, city: e.target.value })}
                  className="w-full min-h-[42px] rounded-xl bg-white/5 border border-white/12 px-3 text-sm text-white"
                  required
                />
              </label>
              <label className="space-y-1">
                <span className="text-xs text-[#b5a7c8]">Country</span>
                <input
                  type="text"
                  value={editDraft.country}
                  onChange={(e) => setEditDraft({ ...editDraft, country: e.target.value })}
                  className="w-full min-h-[42px] rounded-xl bg-white/5 border border-white/12 px-3 text-sm text-white"
                  required
                />
              </label>
              <label className="space-y-1">
                <span className="text-xs text-[#b5a7c8]">Continent</span>
                <select
                  value={editDraft.continent}
                  onChange={(e) =>
                    setEditDraft({ ...editDraft, continent: e.target.value as Continent })
                  }
                  className="w-full min-h-[42px] rounded-xl bg-[#1a0d27] border border-white/12 px-3 text-sm text-white"
                >
                  {CONTINENTS.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-xs text-[#b5a7c8]">Intention</span>
                <select
                  value={editDraft.intention}
                  onChange={(e) =>
                    setEditDraft({ ...editDraft, intention: e.target.value as Intention })
                  }
                  className="w-full min-h-[42px] rounded-xl bg-[#1a0d27] border border-white/12 px-3 text-sm text-white"
                >
                  {INTENTIONS.map((i) => (
                    <option key={i} value={i}>
                      {i}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {privateAccounts[editingUser.userId] && (
              <label className="block space-y-1">
                <span className="text-xs text-[#b5a7c8]">Membership plan</span>
                <select
                  value={editDraft.goldTier}
                  onChange={(e) =>
                    setEditDraft({ ...editDraft, goldTier: e.target.value as GoldTier })
                  }
                  className="w-full min-h-[42px] rounded-xl bg-[#1a0d27] border border-white/12 px-3 text-sm text-white"
                >
                  <option value="free">Free</option>
                  <option value="weekly_199">Cupid Plus · Weekly</option>
                  <option value="monthly_699">Cupid Plus · Monthly</option>
                  <option value="yearly_7999">Cupid Plus · Yearly</option>
                </select>
              </label>
            )}

            <label className="block space-y-1">
              <span className="text-xs text-[#b5a7c8]">Bio</span>
              <textarea
                rows={3}
                maxLength={LIMITS.bioMax}
                value={editDraft.bio}
                onChange={(e) => setEditDraft({ ...editDraft, bio: e.target.value })}
                className="w-full rounded-xl bg-white/5 border border-white/12 px-3 py-2 text-sm text-white resize-none"
              />
            </label>

            <div className="flex flex-wrap items-center gap-5 text-xs text-[#e6e0f0]">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editDraft.verified}
                  onChange={(e) => setEditDraft({ ...editDraft, verified: e.target.checked })}
                  className="accent-emerald-500"
                />
                <span>Verified badge</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editDraft.isPublic}
                  onChange={(e) => setEditDraft({ ...editDraft, isPublic: e.target.checked })}
                  className="accent-rose-500"
                />
                <span>Public in Discover</span>
              </label>
            </div>

            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="min-h-[44px] px-4 rounded-xl bg-white/8 text-xs font-medium text-[#d8d1e6]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="rose-violet-gradient flex-1 min-h-[44px] rounded-xl text-xs font-semibold text-white inline-flex items-center justify-center gap-2"
              >
                {savingEdit && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Save changes</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Profile Confirmation Modal */}
      {confirmDeleteUser && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => !deletingUser && setConfirmDeleteUser(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm glass-panel rounded-3xl p-6 space-y-4 text-center"
          >
            <div className="w-12 h-12 rounded-2xl bg-rose-500/18 border border-rose-400/35 flex items-center justify-center text-rose-300 mx-auto">
              <Trash2 className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h2 className="font-display text-lg font-bold text-white">
                Delete {confirmDeleteUser.displayName}?
              </h2>
              <p className="text-xs text-[#a199b5] leading-relaxed">
                This permanently removes their public profile, status, live plan, and verification submission.
              </p>
            </div>
            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="button"
                disabled={deletingUser}
                onClick={() => setConfirmDeleteUser(null)}
                className="flex-1 min-h-[44px] rounded-xl bg-white/8 text-xs font-medium text-[#d8d1e6]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingUser}
                onClick={() => void handleDeleteUser()}
                className="flex-1 min-h-[44px] rounded-xl bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5"
              >
                {deletingUser && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Delete profile</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[70] bg-[#1d102a] border border-white/15 text-white text-xs font-medium px-4 py-2.5 rounded-2xl shadow-2xl">
          {toast}
        </div>
      )}
    </div>
  );
}
