import React, { useState } from 'react';
import { Bell, BellRing, Bookmark, Calendar, Download, FileText, Search } from 'lucide-react';
import { addDoc, collection, deleteDoc, doc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { ModuleGraphic } from './Graphics';
import type { Notice, SavedNotice, UserProfile } from '../types';

interface Props {
  notices: Notice[];
  savedNotices: SavedNotice[];
  profile: UserProfile | null;
  onRequireSignIn: () => Promise<UserProfile | null>;
}

const CATEGORIES = [
  'All',
  'Examinations',
  'Scholarships',
  'Placements',
  'Events & Clubs',
  'Academic Calendar',
  'General',
];

export function noticeMatchesStudent(notice: Notice, profile: UserProfile | null): boolean {
  if (!profile) return false;
  const branches = (notice.targetBranches || []).map((b) => b.toLowerCase());
  const years = (notice.targetYears || []).map((y) => y.toLowerCase());
  const myBranch = (profile.branch || '').toLowerCase();
  const myYear = (profile.year || '').toLowerCase();
  const branchMatch =
    branches.length === 0 ||
    branches.some((b) => b.includes('all') || b === myBranch);
  const yearMatch =
    years.length === 0 ||
    years.some((y) => y.includes('all') || y === myYear);
  return branchMatch && yearMatch;
}

export const SmartNoticesView: React.FC<Props> = ({
  notices,
  savedNotices,
  profile,
  onRequireSignIn,
}) => {
  const [catFilter, setCatFilter] = useState('All');
  const [onlySaved, setOnlySaved] = useState(false);
  const [onlyMyBranch, setOnlyMyBranch] = useState(false);
  const [search, setSearch] = useState('');

  const savedMap = new Map(savedNotices.map((s) => [s.noticeId, s.id]));
  const published = notices.filter((n) => n.status === 'published');
  const branchReminders = published.filter((n) => noticeMatchesStudent(n, profile));

  const filtered = published.filter((n) => {
    if (catFilter !== 'All' && n.category !== catFilter) return false;
    if (onlySaved && !savedMap.has(n.id)) return false;
    if (onlyMyBranch && !noticeMatchesStudent(n, profile)) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      const hay = `${n.title} ${n.summary} ${n.category} ${(n.targetBranches || []).join(' ')}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  async function toggleSave(noticeId: string) {
    const active = profile || (await onRequireSignIn());
    if (!active) return;
    const existingSaveId = savedMap.get(noticeId);
    try {
      if (existingSaveId) {
        await deleteDoc(doc(db, 'saved_notices', existingSaveId));
      } else {
        await addDoc(collection(db, 'saved_notices'), {
          ownerId: active.uid,
          noticeId,
          createdAt: new Date().toISOString(),
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'saved_notices');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <ModuleGraphic kind="notices" />
          <div>
            <h1 className="font-serif-display text-3xl tracking-tight">Smart Notices</h1>
            <p className="text-sm text-muted">
              Official circulars, PDFs, deadlines & special reminders for your branch.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {profile && (
            <button
              onClick={() => setOnlyMyBranch((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                onlyMyBranch
                  ? 'border-[#D95D39] bg-[#D95D39]/10 text-[#D95D39]'
                  : 'surface-card text-muted hover:opacity-85'
              }`}
            >
              <BellRing className="h-3.5 w-3.5" />
              For {profile.branch} ({branchReminders.length})
            </button>
          )}
          <button
            onClick={() => setOnlySaved((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
              onlySaved
                ? 'border-amber-500 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                : 'surface-card text-muted hover:opacity-85'
            }`}
          >
            <Bookmark className="h-3.5 w-3.5" />
            Saved ({savedNotices.length})
          </button>
        </div>
      </div>

      {/* Special Branch Reminders Highlight */}
      {profile && branchReminders.length > 0 && (
        <div className="rounded-2xl border border-[#D95D39]/30 bg-[#D95D39]/8 p-4 space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#D95D39]">
            <Bell className="h-4 w-4" />
            Special Reminders for {profile.branch} · {profile.year}
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {branchReminders.slice(0, 4).map((r) => (
              <div key={r.id} className="surface-card rounded-xl p-3 text-xs space-y-1">
                <div className="font-semibold">{r.title}</div>
                <p className="text-muted">
                  {r.reminderMessage || r.summary}
                </p>
                {r.deadline && r.deadline !== 'None stated' && (
                  <div className="font-mono text-[11px] font-semibold text-[#D95D39]">
                    Due: {r.deadline}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="surface-card flex flex-col gap-3 rounded-2xl p-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {CATEGORIES.map((c) => (
            <button
              key={c}
              onClick={() => setCatFilter(c)}
              className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                catFilter === c
                  ? 'bg-[#14151A] text-white dark:bg-white dark:text-[#14151A]'
                  : 'text-muted hover:opacity-80'
              }`}
            >
              {c}
            </button>
          ))}
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-muted" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search notices, branch, exam..."
            className="surface-subtle w-full rounded-xl py-2 pl-8 pr-3 text-xs focus:outline-none"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="surface-card rounded-2xl p-10 text-center text-sm text-muted">
          No published notices match your filter yet. Admins can upload PDF or media circulars from Admin Studio.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((n) => {
            const isSaved = savedMap.has(n.id);
            const targeted = noticeMatchesStudent(n, profile);
            return (
              <div
                key={n.id}
                className="surface-card rounded-2xl p-5 transition hover:border-[#D95D39]/40"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                        {n.category}
                      </span>
                      {targeted && (
                        <span className="rounded-md bg-[#D95D39]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#D95D39]">
                          Targeted to Your Branch
                        </span>
                      )}
                      {n.deadline && n.deadline !== 'None stated' && (
                        <span className="inline-flex items-center gap-1 rounded-md border border-rose-500/30 bg-rose-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                          <Calendar className="h-3 w-3" />
                          Deadline: {n.deadline}
                        </span>
                      )}
                    </div>
                    <h3 className="text-base font-bold">{n.title}</h3>
                  </div>
                  <button
                    onClick={() => toggleSave(n.id)}
                    className={`rounded-xl border p-2 transition ${
                      isSaved
                        ? 'border-amber-500 bg-amber-500/15 text-amber-600 dark:text-amber-300'
                        : 'surface-subtle text-muted hover:opacity-80'
                    }`}
                    title={isSaved ? 'Remove bookmark' : 'Save notice'}
                  >
                    <Bookmark className="h-4 w-4" />
                  </button>
                </div>

                <p className="mt-2 text-xs leading-relaxed text-muted">{n.summary}</p>

                {n.attachmentDataUrl && (
                  <div className="mt-3">
                    {n.attachmentType?.startsWith('image/') ? (
                      <img
                        src={n.attachmentDataUrl}
                        alt={n.attachmentName || n.title}
                        className="max-h-64 rounded-xl border border-[var(--border-hairline)] object-contain"
                      />
                    ) : (
                      <a
                        href={n.attachmentDataUrl}
                        download={n.attachmentName || 'notice.pdf'}
                        className="surface-subtle inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold hover:opacity-85"
                      >
                        <FileText className="h-4 w-4 text-[#D95D39]" />
                        <span>{n.attachmentName || 'Download Attached PDF'}</span>
                        <Download className="h-3.5 w-3.5 text-muted" />
                      </a>
                    )}
                  </div>
                )}

                <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[var(--border-hairline)] pt-2.5 text-[11px] text-muted">
                  <span>Branches: {(n.targetBranches || ['All']).join(', ')}</span>
                  <span>·</span>
                  <span>Years: {(n.targetYears || ['All']).join(', ')}</span>
                  <span>·</span>
                  <span>Posted by {n.publishedByEmail}</span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
