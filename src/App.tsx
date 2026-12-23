import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Bell,
  BellRing,
  Compass,
  ExternalLink,
  LogIn,
  LogOut,
  Moon,
  Search,
  ShieldCheck,
  ShoppingBag,
  Sun,
  User,
  Users,
} from 'lucide-react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import {
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  auth,
  db,
  ensureLocalhostOrigin,
  handleFirestoreError,
  OperationType,
  signInWithGmail,
} from './firebase';
import { apiPost } from './api';
import { FindItView } from './components/FindItView';
import { MarketplaceView } from './components/MarketplaceView';
import { CollegeSphereView } from './components/CollegeSphereView';
import { SmartNoticesView, noticeMatchesStudent } from './components/SmartNoticesView';
import { AdminStudioView } from './components/AdminStudioView';
import { CampusHeroGraphic, ModuleGraphic } from './components/Graphics';
import type {
  AdminInvite,
  Community,
  LostFoundItem,
  MarketplaceListing,
  Notice,
  SavedNotice,
  SphereComment,
  SpherePost,
  UserProfile,
} from './types';

type TabKey = 'overview' | 'findit' | 'marketplace' | 'sphere' | 'notices' | 'profile' | 'admin';

export default function App() {
  const [activeTab, setActiveTab] = useState<TabKey>('overview');
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    return localStorage.getItem('peerly_theme') === 'dark';
  });
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authError, setAuthError] = useState('');
  const [showOpenInBrowser, setShowOpenInBrowser] = useState(false);

  const [items, setItems] = useState<LostFoundItem[]>([]);
  const [listings, setListings] = useState<MarketplaceListing[]>([]);
  const [communities, setCommunities] = useState<Community[]>([]);
  const [posts, setPosts] = useState<SpherePost[]>([]);
  const [comments, setComments] = useState<SphereComment[]>([]);
  const [notices, setNotices] = useState<Notice[]>([]);
  const [savedNotices, setSavedNotices] = useState<SavedNotice[]>([]);
  const [adminInvites, setAdminInvites] = useState<AdminInvite[]>([]);

  const [branch, setBranch] = useState('CSE (AI)');
  const [year, setYear] = useState('1st Year');
  const [serialNo, setSerialNo] = useState('');
  const [profileSavedMsg, setProfileSavedMsg] = useState('');

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    localStorage.setItem('peerly_theme', darkMode ? 'dark' : 'light');
  }, [darkMode]);

  useEffect(() => {
    ensureLocalhostOrigin();
  }, []);

  useEffect(() => {
    let unsubs: Unsubscribe[] = [];
    const clearSubs = () => {
      unsubs.forEach((u) => u());
      unsubs = [];
    };

    const unsubAuth = onAuthStateChanged(auth, async (user) => {
      clearSubs();
      if (!user) {
        setProfile(null);
        setSavedNotices([]);
        setAdminInvites([]);
        try {
          const res = await fetch('/api/public-preview');
          if (res.ok) {
            const data = await res.json();
            setItems(data.lostFound || []);
            setListings(data.marketplace || []);
            setCommunities(data.communities || []);
            setPosts(data.posts || []);
            setNotices(data.notices || []);
          }
        } catch {
          // ignore
        }
        return;
      }

      const email = (user.email || '').trim().toLowerCase();
      if (!email.endsWith('@gmail.com')) {
        await signOut(auth);
        setAuthError('Only @gmail.com accounts are permitted on Peerly right now.');
        return;
      }

      try {
        const res = await apiPost<{ profile: UserProfile }>('/api/auth/sync-profile', {});
        setProfile(res.profile);
        setBranch(res.profile.branch || 'CSE (AI)');
        setYear(res.profile.year || '1st Year');
        setSerialNo(res.profile.collegeSerialNo || '');
        setAuthError('');

        unsubs.push(
          onSnapshot(
            query(collection(db, 'lost_found_items'), orderBy('createdAt', 'desc')),
            (snap) => setItems(snap.docs.map((d) => ({ id: d.id, ...d.data() } as LostFoundItem))),
            (err) => handleFirestoreError(err, OperationType.LIST, 'lost_found_items')
          ),
          onSnapshot(
            query(collection(db, 'marketplace_listings'), orderBy('createdAt', 'desc')),
            (snap) =>
              setListings(snap.docs.map((d) => ({ id: d.id, ...d.data() } as MarketplaceListing))),
            (err) => handleFirestoreError(err, OperationType.LIST, 'marketplace_listings')
          ),
          onSnapshot(
            collection(db, 'communities'),
            (snap) => setCommunities(snap.docs.map((d) => ({ id: d.id, ...d.data() } as Community))),
            (err) => handleFirestoreError(err, OperationType.LIST, 'communities')
          ),
          onSnapshot(
            query(collection(db, 'sphere_posts'), orderBy('createdAt', 'desc')),
            (snap) => setPosts(snap.docs.map((d) => ({ id: d.id, ...d.data() } as SpherePost))),
            (err) => handleFirestoreError(err, OperationType.LIST, 'sphere_posts')
          ),
          onSnapshot(
            query(collection(db, 'sphere_comments'), orderBy('createdAt', 'asc')),
            (snap) =>
              setComments(snap.docs.map((d) => ({ id: d.id, ...d.data() } as SphereComment))),
            (err) => handleFirestoreError(err, OperationType.LIST, 'sphere_comments')
          ),
          onSnapshot(
            res.profile.role === 'admin' || res.profile.role === 'super_admin'
              ? query(collection(db, 'notices'), orderBy('createdAt', 'desc'))
              : query(
                  collection(db, 'notices'),
                  where('status', '==', 'published'),
                  orderBy('createdAt', 'desc')
                ),
            (snap) => setNotices(snap.docs.map((d) => ({ id: d.id, ...d.data() } as Notice))),
            (err) => handleFirestoreError(err, OperationType.LIST, 'notices')
          ),
          onSnapshot(
            query(collection(db, 'saved_notices'), where('ownerId', '==', user.uid)),
            (snap) =>
              setSavedNotices(snap.docs.map((d) => ({ id: d.id, ...d.data() } as SavedNotice))),
            (err) => handleFirestoreError(err, OperationType.LIST, 'saved_notices')
          )
        );

        if (res.profile.email.toLowerCase() === 'peerly16@gmail.com') {
          unsubs.push(
            onSnapshot(
              collection(db, 'admin_invites'),
              (snap) =>
                setAdminInvites(snap.docs.map((d) => ({ id: d.id, ...d.data() } as AdminInvite))),
              (err) => handleFirestoreError(err, OperationType.LIST, 'admin_invites')
            )
          );
        }
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'Failed to load profile.');
      }
    });

    return () => {
      unsubAuth();
      clearSubs();
    };
  }, []);

  async function handleSignIn(): Promise<UserProfile | null> {
    setAuthError('');
    setShowOpenInBrowser(false);
    try {
      await signInWithGmail();
      const res = await apiPost<{ profile: UserProfile }>('/api/auth/sync-profile', {});
      setProfile(res.profile);
      return res.profile;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in failed.';
      setAuthError(msg);
      if (
        window.self !== window.top ||
        msg.includes('popup-blocked') ||
        msg.includes('unauthorized-domain')
      ) {
        setShowOpenInBrowser(true);
      }
      return null;
    }
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!profile) return;
    setProfileSavedMsg('');
    try {
      const trimmedSerial = serialNo.trim();
      await updateDoc(doc(db, 'users', profile.uid), {
        branch,
        year,
        collegeSerialNo: trimmedSerial,
        verificationStatus: trimmedSerial ? 'psit_verified' : 'gmail_verified',
      });
      setProfile({
        ...profile,
        branch,
        year,
        collegeSerialNo: trimmedSerial,
        verificationStatus: trimmedSerial ? 'psit_verified' : 'gmail_verified',
      });
      setProfileSavedMsg('Profile updated.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${profile.uid}`);
    }
  }

  const isAdmin = profile?.role === 'admin' || profile?.role === 'super_admin';
  const branchAlerts = notices.filter(
    (n) => n.status === 'published' && noticeMatchesStudent(n, profile)
  );

  const navItems: { key: TabKey; label: string; icon: React.ReactNode }[] = [
    { key: 'overview', label: 'Overview', icon: <Compass className="h-4 w-4" /> },
    { key: 'findit', label: 'FindIT', icon: <Search className="h-4 w-4" /> },
    { key: 'marketplace', label: 'Marketplace', icon: <ShoppingBag className="h-4 w-4" /> },
    { key: 'sphere', label: 'CollegeSphere', icon: <Users className="h-4 w-4" /> },
    { key: 'notices', label: 'Smart Notices', icon: <Bell className="h-4 w-4" /> },
    { key: 'profile', label: 'Student UID', icon: <User className="h-4 w-4" /> },
    ...(isAdmin
      ? [{ key: 'admin' as TabKey, label: 'Admin Studio', icon: <ShieldCheck className="h-4 w-4" /> }]
      : []),
  ];

  return (
    <div className="min-h-screen flex flex-col pb-20 md:pb-0">
      {/* Top Editorial Navigation Bar */}
      <header
        style={{ backgroundColor: 'var(--bg-nav)', borderColor: 'var(--border-hairline)' }}
        className="sticky top-0 z-40 border-b backdrop-blur-md"
      >
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 lg:px-6">
          <div className="flex items-center gap-6">
            <button
              onClick={() => setActiveTab('overview')}
              className="flex items-center gap-2.5 text-left"
            >
              <img
                src="/peerly-logo.jpg"
                alt="Peerly"
                className="h-9 w-9 rounded-xl object-cover border border-[var(--border-hairline)]"
              />
              <div>
                <div className="text-base font-extrabold tracking-tight leading-none">Peerly</div>
                <div className="text-[11px] text-muted mt-0.5">PSIT Kanpur</div>
              </div>
            </button>

            <nav className="hidden md:flex items-center gap-1">
              {navItems.map((item) => (
                <button
                  key={item.key}
                  onClick={() => setActiveTab(item.key)}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                    activeTab === item.key
                      ? 'bg-[#14151A] text-white dark:bg-white dark:text-[#14151A]'
                      : 'text-muted hover:opacity-80'
                  }`}
                >
                  {item.icon}
                  {item.label}
                </button>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-2.5">
            {/* Day / Night Mode Toggle */}
            <button
              onClick={() => setDarkMode((d) => !d)}
              className="surface-card inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition hover:opacity-85"
              title={darkMode ? 'Switch to Day Mode' : 'Switch to Night Mode'}
            >
              {darkMode ? <Sun className="h-3.5 w-3.5 text-amber-400" /> : <Moon className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">{darkMode ? 'Day' : 'Night'}</span>
            </button>

            {profile ? (
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setActiveTab('profile')}
                  className="surface-card inline-flex items-center gap-2 rounded-xl px-3 py-1.5 text-xs font-semibold"
                >
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  <span className="max-w-[110px] truncate">{profile.displayName}</span>
                </button>
                <button
                  onClick={() => signOut(auth)}
                  className="surface-card rounded-xl p-2 text-muted hover:text-rose-500"
                  title="Sign out"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <button
                onClick={handleSignIn}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#D95D39] px-3.5 py-2 text-xs font-semibold text-white hover:opacity-90"
              >
                <LogIn className="h-3.5 w-3.5" />
                Sign in with Gmail
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 lg:px-6 space-y-6">
        {/* Targeted Branch Reminder Ticker */}
        {profile && branchAlerts.length > 0 && activeTab !== 'notices' && (
          <button
            onClick={() => setActiveTab('notices')}
            className="w-full flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#D95D39]/30 bg-[#D95D39]/10 px-4 py-2.5 text-left text-xs transition hover:bg-[#D95D39]/15"
          >
            <span className="flex items-center gap-2 font-semibold text-[#D95D39]">
              <BellRing className="h-4 w-4 shrink-0" />
              Special Reminder for {profile.branch}: {branchAlerts[0].reminderMessage || branchAlerts[0].title}
            </span>
            <span className="font-mono text-[11px] font-semibold underline">
              View {branchAlerts.length} notice{branchAlerts.length > 1 ? 's' : ''} →
            </span>
          </button>
        )}

        {authError && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-700 dark:text-rose-200">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{authError}</span>
            </div>
            {showOpenInBrowser && (
              <a
                href={window.location.href}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-3 py-1.5 font-semibold text-white"
              >
                Open in Browser to Sign In <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>
        )}

        {activeTab === 'overview' && (
          <div className="space-y-8">
            {/* Editorial Campus Hero with Custom Illustration */}
            <div className="surface-card campus-grid-bg rounded-3xl p-6 sm:p-10">
              <div className="flex flex-col gap-8 lg:flex-row lg:items-center lg:justify-between">
                <div className="max-w-xl space-y-4">
                  <div className="surface-subtle inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold">
                    <span className="h-2 w-2 rounded-full bg-[#D95D39]" />
                    Pranveer Singh Institute of Technology · Kanpur
                  </div>
                  <h1 className="font-serif-display text-4xl sm:text-5xl leading-[1.08] tracking-tight">
                    One campus. <span className="italic text-[#D95D39]">Four connections</span> that keep students in sync.
                  </h1>
                  <p className="text-sm leading-relaxed text-muted">
                    Recover misplaced belongings, exchange pre-owned textbooks and calculators, join peer study circles, and never miss a branch-specific deadline.
                  </p>
                  <div className="flex flex-wrap gap-3 pt-1">
                    <button
                      onClick={() => setActiveTab('findit')}
                      className="rounded-xl bg-[#14151A] px-4 py-2.5 text-xs font-semibold text-white dark:bg-white dark:text-[#14151A]"
                    >
                      Explore FindIT
                    </button>
                    <button
                      onClick={() => setActiveTab('notices')}
                      className="surface-subtle rounded-xl px-4 py-2.5 text-xs font-semibold"
                    >
                      Check Smart Notices
                    </button>
                  </div>
                </div>
                <div className="flex justify-center lg:justify-end">
                  <CampusHeroGraphic />
                </div>
              </div>
            </div>

            {/* 4-Module Illustrated Grid */}
            <div className="grid gap-4 sm:grid-cols-2">
              <button
                onClick={() => setActiveTab('findit')}
                className="surface-card group flex items-start gap-4 rounded-2xl p-5 text-left transition hover:border-[#D95D39]/50"
              >
                <ModuleGraphic kind="findit" />
                <div className="flex-1">
                  <div className="flex items-center justify-between">
                    <h2 className="text-base font-bold group-hover:text-[#D95D39]">
                      FindIT · Lost & Found
                    </h2>
                    <span className="font-mono text-xs text-muted">{items.length}</span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-muted">
                    Snap a photo to auto-draft reports and rank potential matches with human verification.
                  </p>
                </div>
              </button>

              <button
                onClick={() => setActiveTab('marketplace')}
                className="surface-card group flex items-start gap-4 rounded-2xl p-5 text-left transition hover:border-indigo-500/50"
              >
                <ModuleGraphic kind="marketplace" />
                <div className="flex-1">
                  <div className="flex items-center justify-between">
                    <h2 className="text-base font-bold group-hover:text-indigo-600 dark:group-hover:text-indigo-400">
                      Peer Marketplace
                    </h2>
                    <span className="font-mono text-xs text-muted">{listings.length}</span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-muted">
                    Buy and reuse textbooks, calculators, and lab tools directly with fellow students.
                  </p>
                </div>
              </button>

              <button
                onClick={() => setActiveTab('sphere')}
                className="surface-card group flex items-start gap-4 rounded-2xl p-5 text-left transition hover:border-emerald-500/50"
              >
                <ModuleGraphic kind="sphere" />
                <div className="flex-1">
                  <div className="flex items-center justify-between">
                    <h2 className="text-base font-bold group-hover:text-emerald-600 dark:group-hover:text-emerald-400">
                      CollegeSphere
                    </h2>
                    <span className="font-mono text-xs text-muted">{posts.length}</span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-muted">
                    AI/ML, Hackathon, and Placement circles with thread summaries and grounded Q&A.
                  </p>
                </div>
              </button>

              <button
                onClick={() => setActiveTab('notices')}
                className="surface-card group flex items-start gap-4 rounded-2xl p-5 text-left transition hover:border-amber-500/50"
              >
                <ModuleGraphic kind="notices" />
                <div className="flex-1">
                  <div className="flex items-center justify-between">
                    <h2 className="text-base font-bold group-hover:text-amber-600 dark:group-hover:text-amber-400">
                      Smart Notices
                    </h2>
                    <span className="font-mono text-xs text-muted">
                      {notices.filter((n) => n.status === 'published').length}
                    </span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-muted">
                    PDF & media circulars scanned for deadlines with targeted reminders for your branch.
                  </p>
                </div>
              </button>
            </div>
          </div>
        )}

        {activeTab === 'findit' && (
          <FindItView items={items} profile={profile} onRequireSignIn={handleSignIn} />
        )}

        {activeTab === 'marketplace' && (
          <MarketplaceView listings={listings} profile={profile} onRequireSignIn={handleSignIn} />
        )}

        {activeTab === 'sphere' && (
          <CollegeSphereView
            communities={communities}
            posts={posts}
            comments={comments}
            profile={profile}
            onRequireSignIn={handleSignIn}
          />
        )}

        {activeTab === 'notices' && (
          <SmartNoticesView
            notices={notices}
            savedNotices={savedNotices}
            profile={profile}
            onRequireSignIn={handleSignIn}
          />
        )}

        {activeTab === 'profile' && (
          <div className="max-w-xl space-y-5">
            <div>
              <h1 className="font-serif-display text-3xl tracking-tight">Student Profile & College UID</h1>
              <p className="text-sm text-muted">
                Signed in with Gmail now; ready to link your PSIT College Serial Number as UID once institutional permission is enabled.
              </p>
            </div>

            {!profile ? (
              <div className="surface-card rounded-2xl p-6 space-y-4">
                <p className="text-sm text-muted">
                  Sign in with your <span className="font-semibold text-[#D95D39]">@gmail.com</span> account to set your branch, year, and College UID.
                </p>
                <button
                  onClick={handleSignIn}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#D95D39] px-4 py-2.5 text-xs font-semibold text-white"
                >
                  <LogIn className="h-4 w-4" /> Sign in with Gmail
                </button>
              </div>
            ) : (
              <form onSubmit={handleSaveProfile} className="surface-card rounded-2xl p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-[var(--border-hairline)] pb-3">
                  <div>
                    <div className="text-sm font-bold">{profile.displayName}</div>
                    <div className="text-xs text-muted">{profile.email}</div>
                  </div>
                  <span className="rounded-full bg-emerald-500/15 px-3 py-1 text-[11px] font-semibold uppercase text-emerald-700 dark:text-emerald-300">
                    {profile.role.replace('_', ' ')}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-muted">Branch</label>
                    <select
                      value={branch}
                      onChange={(e) => setBranch(e.target.value)}
                      className="surface-subtle w-full rounded-xl px-3 py-2 text-sm"
                    >
                      <option value="CSE (AI)">CSE (AI)</option>
                      <option value="CSE">CSE</option>
                      <option value="CSE (AI & ML)">CSE (AI & ML)</option>
                      <option value="IT">IT</option>
                      <option value="ECE">ECE</option>
                      <option value="ME">ME</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-muted">Year</label>
                    <select
                      value={year}
                      onChange={(e) => setYear(e.target.value)}
                      className="surface-subtle w-full rounded-xl px-3 py-2 text-sm"
                    >
                      <option value="1st Year">1st Year</option>
                      <option value="2nd Year">2nd Year</option>
                      <option value="3rd Year">3rd Year</option>
                      <option value="4th Year">4th Year</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-muted">
                    College Serial Number / UID (Optional until college sync)
                  </label>
                  <input
                    value={serialNo}
                    onChange={(e) => setSerialNo(e.target.value)}
                    placeholder="e.g. PSIT-2026-XXXX"
                    className="surface-subtle w-full rounded-xl px-3.5 py-2.5 font-mono text-sm"
                  />
                </div>

                {profileSavedMsg && (
                  <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
                    {profileSavedMsg}
                  </div>
                )}

                <button
                  type="submit"
                  className="rounded-xl bg-[#D95D39] px-5 py-2 text-xs font-semibold text-white hover:opacity-90"
                >
                  Save Profile
                </button>
              </form>
            )}
          </div>
        )}

        {activeTab === 'admin' && profile && isAdmin && (
          <AdminStudioView profile={profile} notices={notices} adminInvites={adminInvites} />
        )}
      </main>

      {/* Mobile Bottom Navigation */}
      <nav
        style={{ backgroundColor: 'var(--bg-nav)', borderColor: 'var(--border-hairline)' }}
        className="fixed bottom-0 inset-x-0 z-40 flex items-center justify-around border-t px-2 py-2 backdrop-blur-md md:hidden"
      >
        {navItems.slice(0, 5).map((item) => (
          <button
            key={item.key}
            onClick={() => setActiveTab(item.key)}
            className={`flex flex-col items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-semibold ${
              activeTab === item.key ? 'text-[#D95D39]' : 'text-muted'
            }`}
          >
            {item.icon}
            <span>{item.label.split(' ')[0]}</span>
          </button>
        ))}
        {isAdmin && (
          <button
            onClick={() => setActiveTab('admin')}
            className={`flex flex-col items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-semibold ${
              activeTab === 'admin' ? 'text-[#D95D39]' : 'text-muted'
            }`}
          >
            <ShieldCheck className="h-4 w-4" />
            <span>Admin</span>
          </button>
        )}
      </nav>
    </div>
  );
}
