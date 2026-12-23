import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  Shield,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import { addDoc, collection, doc, updateDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { apiPost } from '../api';
import { resizeImageToDataUrl } from '../utils/image';
import type { AdminInvite, Notice, UserProfile } from '../types';

interface Props {
  profile: UserProfile;
  notices: Notice[];
  adminInvites: AdminInvite[];
}

export const AdminStudioView: React.FC<Props> = ({ profile, notices, adminInvites }) => {
  const isSuperAdmin = profile.email.toLowerCase() === 'peerly16@gmail.com';

  // Notice extraction & media/PDF upload
  const [rawText, setRawText] = useState('');
  const [attachmentDataUrl, setAttachmentDataUrl] = useState('');
  const [attachmentName, setAttachmentName] = useState('');
  const [attachmentType, setAttachmentType] = useState('');
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [reminderMessage, setReminderMessage] = useState('');
  const [category, setCategory] = useState('General');
  const [deadline, setDeadline] = useState('None stated');
  const [targetBranches, setTargetBranches] = useState('All Branches');
  const [targetYears, setTargetYears] = useState('All Years');
  const [eligibilityUnclear, setEligibilityUnclear] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [noticeMsg, setNoticeMsg] = useState('');

  // Super Admin invite management
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [adminBusy, setAdminBusy] = useState(false);
  const [adminMsg, setAdminMsg] = useState('');

  const reviewQueue = notices.filter((n) => n.status === 'needs_review');

  async function handleFilePick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setNoticeMsg('');
    if (file.type.startsWith('image/')) {
      try {
        const resized = await resizeImageToDataUrl(file, 1000, 0.82);
        setAttachmentDataUrl(resized);
        setAttachmentName(file.name);
        setAttachmentType(file.type);
      } catch (err) {
        setNoticeMsg(err instanceof Error ? err.message : 'Could not process image.');
      }
      return;
    }
    if (file.type === 'application/pdf') {
      if (file.size > 420 * 1024) {
        setNoticeMsg('PDF must be under 420 KB to store directly on the notice.');
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        setAttachmentDataUrl(String(reader.result || ''));
        setAttachmentName(file.name);
        setAttachmentType('application/pdf');
      };
      reader.readAsDataURL(file);
      return;
    }
    setNoticeMsg('Please upload a PDF or image (PNG/JPG/WebP) file.');
  }

  async function handleAiExtract() {
    if (!rawText.trim() && !attachmentDataUrl) return;
    setNoticeMsg('');
    setAiBusy(true);
    try {
      const res = await apiPost<{
        title?: string;
        summary?: string;
        category?: string;
        deadline?: string;
        targetBranches?: string[];
        targetYears?: string[];
        eligibilityUnclear?: boolean;
        reminderMessage?: string;
      }>('/api/ai/notices/extract', { rawText, fileDataUrl: attachmentDataUrl });
      if (res.title) setTitle(res.title);
      if (res.summary) setSummary(res.summary);
      if (res.category) setCategory(res.category);
      if (res.deadline) setDeadline(res.deadline);
      if (Array.isArray(res.targetBranches)) setTargetBranches(res.targetBranches.join(', '));
      if (Array.isArray(res.targetYears)) setTargetYears(res.targetYears.join(', '));
      if (res.reminderMessage) setReminderMessage(res.reminderMessage);
      setEligibilityUnclear(Boolean(res.eligibilityUnclear));
    } catch (err) {
      setNoticeMsg(err instanceof Error ? err.message : 'AI extraction failed.');
    } finally {
      setAiBusy(false);
    }
  }

  async function handlePublishNotice(status: 'published' | 'needs_review') {
    if (!title.trim() || !summary.trim()) {
      setNoticeMsg('Title and summary are required.');
      return;
    }
    setPublishing(true);
    setNoticeMsg('');
    try {
      await addDoc(collection(db, 'notices'), {
        title: title.trim(),
        summary: summary.trim(),
        rawText: rawText.trim(),
        category,
        deadline: deadline.trim() || 'None stated',
        targetBranches: targetBranches
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        targetYears: targetYears
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        eligibilityUnclear,
        reminderMessage: reminderMessage.trim(),
        attachmentDataUrl,
        attachmentName,
        attachmentType,
        status,
        ownerId: profile.uid,
        publishedByEmail: profile.email,
        createdAt: new Date().toISOString(),
      });
      setRawText('');
      setAttachmentDataUrl('');
      setAttachmentName('');
      setAttachmentType('');
      setTitle('');
      setSummary('');
      setReminderMessage('');
      setDeadline('None stated');
      setEligibilityUnclear(false);
      setNoticeMsg(
        status === 'published'
          ? 'Notice published & special branch reminders activated!'
          : 'Saved to admin review queue.'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'notices');
    } finally {
      setPublishing(false);
    }
  }

  async function handleApproveQueued(notice: Notice) {
    try {
      await updateDoc(doc(db, 'notices', notice.id), {
        status: 'published',
        eligibilityUnclear: false,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `notices/${notice.id}`);
    }
  }

  async function handleManageAdmin(email: string, action: 'grant' | 'revoke') {
    setAdminMsg('');
    setAdminBusy(true);
    try {
      await apiPost('/api/admin/manage', { email, action });
      setAdminMsg(
        action === 'grant'
          ? `Granted admin access to ${email}`
          : `Revoked admin access for ${email}`
      );
      if (action === 'grant') setNewAdminEmail('');
    } catch (err) {
      setAdminMsg(err instanceof Error ? err.message : 'Admin update failed.');
    } finally {
      setAdminBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <div className="inline-flex items-center gap-2 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-xs font-semibold text-amber-700 dark:text-amber-300">
          <ShieldCheck className="h-3.5 w-3.5" />
          {isSuperAdmin ? 'Super Admin Studio' : 'Admin Notice Studio'}
        </div>
        <h1 className="mt-2 font-serif-display text-3xl tracking-tight">Admin Studio</h1>
        <p className="text-sm text-muted">
          Upload PDF or media circulars for AI scanning, send branch-targeted reminders
          {isSuperAdmin ? ', and manage campus admin permissions.' : '.'}
        </p>
      </div>

      {/* Super Admin Only: Manage Admins */}
      {isSuperAdmin && (
        <div className="surface-card rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-[#D95D39]" />
            <h2 className="text-sm font-bold">Super Admin Access Control (peerly16@gmail.com)</h2>
          </div>
          <p className="text-xs text-muted">
            Grant or revoke Admin privileges for any team member or faculty Gmail address.
          </p>

          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              value={newAdminEmail}
              onChange={(e) => setNewAdminEmail(e.target.value)}
              placeholder="teammate@gmail.com"
              className="surface-subtle flex-1 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#D95D39]/40"
            />
            <button
              onClick={() => handleManageAdmin(newAdminEmail, 'grant')}
              disabled={adminBusy || !newAdminEmail.trim()}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#D95D39] px-4 py-2.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
            >
              <UserPlus className="h-3.5 w-3.5" />
              Make Admin
            </button>
          </div>

          {adminMsg && (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
              {adminMsg}
            </div>
          )}

          <div className="space-y-2">
            <div className="text-xs font-semibold text-muted">Active Delegated Admins</div>
            {adminInvites.length === 0 ? (
              <p className="text-xs text-muted">No delegated admins added yet.</p>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2">
                {adminInvites.map((inv) => (
                  <div
                    key={inv.id}
                    className="surface-subtle flex items-center justify-between rounded-xl px-3 py-2 text-xs"
                  >
                    <span className="truncate font-medium">{inv.email}</span>
                    <button
                      onClick={() => handleManageAdmin(inv.email, 'revoke')}
                      disabled={adminBusy}
                      className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400 hover:underline"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Revoke
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Smart Notice Publisher with PDF/Media Upload */}
      <div className="surface-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold">Upload Official Notice (PDF, Image, or Text)</h2>
          <button
            type="button"
            onClick={handleAiExtract}
            disabled={aiBusy || (!rawText.trim() && !attachmentDataUrl)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500/15 border border-amber-500/30 px-3.5 py-2 text-xs font-semibold text-amber-800 dark:text-amber-200 hover:bg-amber-500/25 disabled:opacity-50"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {aiBusy ? 'Scanning Notice...' : 'AI Scan PDF / Media & Extract'}
          </button>
        </div>

        {/* PDF / Media Upload Box */}
        <div className="flex flex-wrap items-center gap-3">
          <label className="surface-subtle flex flex-1 cursor-pointer items-center justify-between rounded-xl border-dashed px-4 py-3 text-xs hover:border-[#D95D39]">
            <span className="flex items-center gap-2 font-medium">
              <Upload className="h-4 w-4 text-[#D95D39]" />
              {attachmentName
                ? `Attached: ${attachmentName}`
                : 'Upload Notice PDF or Circular Image (PNG / JPG)'}
            </span>
            <span className="text-[11px] text-muted">Max 420 KB PDF</span>
            <input type="file" accept=".pdf,image/*" onChange={handleFilePick} className="hidden" />
          </label>
          {attachmentDataUrl && (
            <button
              type="button"
              onClick={() => {
                setAttachmentDataUrl('');
                setAttachmentName('');
                setAttachmentType('');
              }}
              className="surface-subtle rounded-xl p-2.5 text-muted hover:text-rose-500"
              title="Remove attachment"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {attachmentDataUrl && attachmentType.startsWith('image/') && (
          <img
            src={attachmentDataUrl}
            alt="Notice preview"
            className="max-h-48 rounded-xl border border-[var(--border-hairline)] object-contain"
          />
        )}
        {attachmentDataUrl && attachmentType === 'application/pdf' && (
          <div className="surface-subtle flex items-center gap-2 rounded-xl px-3 py-2 text-xs">
            <FileText className="h-4 w-4 text-[#D95D39]" />
            <span>PDF ready for AI scanning & student download ({attachmentName})</span>
          </div>
        )}

        <textarea
          rows={3}
          value={rawText}
          onChange={(e) => setRawText(e.target.value)}
          placeholder="Optional: paste additional circular text or notes here..."
          className="surface-subtle w-full rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#D95D39]/40"
        />

        {eligibilityUnclear && (
          <div className="flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
            <AlertCircle className="h-4 w-4 shrink-0" />
            AI flagged eligibility as unclear in the original notice. Please verify Branches & Years before publishing.
          </div>
        )}

        <div className="grid gap-3 md:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-muted">Notice Title</label>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="surface-subtle w-full rounded-xl px-3.5 py-2 text-sm focus:outline-none"
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="mb-1 block text-xs font-medium text-muted">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="surface-subtle w-full rounded-xl px-3 py-2 text-xs"
              >
                <option value="Examinations">Examinations</option>
                <option value="Scholarships">Scholarships</option>
                <option value="Placements">Placements</option>
                <option value="Events & Clubs">Events & Clubs</option>
                <option value="Academic Calendar">Academic Calendar</option>
                <option value="General">General</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted">Deadline</label>
              <input
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="surface-subtle w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-muted">
              Concerned Branches (comma-separated)
            </label>
            <input
              value={targetBranches}
              onChange={(e) => setTargetBranches(e.target.value)}
              className="surface-subtle w-full rounded-xl px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-muted">
              Concerned Years (comma-separated)
            </label>
            <input
              value={targetYears}
              onChange={(e) => setTargetYears(e.target.value)}
              className="surface-subtle w-full rounded-xl px-3 py-2 text-xs"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-muted">Student Summary</label>
          <textarea
            rows={2}
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            className="surface-subtle w-full rounded-xl px-3.5 py-2 text-sm"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-muted">
            Special Branch Reminder Message (sent to concerned students)
          </label>
          <input
            value={reminderMessage}
            onChange={(e) => setReminderMessage(e.target.value)}
            placeholder="e.g. CSE (AI) 1st Year: Submit exam form before Friday 5 PM."
            className="surface-subtle w-full rounded-xl px-3.5 py-2 text-sm"
          />
        </div>

        {noticeMsg && (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
            {noticeMsg}
          </div>
        )}

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={() => handlePublishNotice('needs_review')}
            disabled={publishing}
            className="surface-subtle rounded-xl px-4 py-2 text-xs font-semibold hover:opacity-85"
          >
            Save to Review Queue
          </button>
          <button
            type="button"
            onClick={() => handlePublishNotice('published')}
            disabled={publishing}
            className="rounded-xl bg-[#D95D39] px-5 py-2 text-xs font-semibold text-white hover:opacity-90"
          >
            {publishing ? 'Publishing...' : 'Publish & Notify Branches'}
          </button>
        </div>
      </div>

      {reviewQueue.length > 0 && (
        <div className="surface-card rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-bold">Pending Admin Review ({reviewQueue.length})</h3>
          {reviewQueue.map((n) => (
            <div
              key={n.id}
              className="surface-subtle flex flex-col gap-2 rounded-xl p-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <div className="text-sm font-semibold">{n.title}</div>
                <div className="text-xs text-muted">{n.summary}</div>
              </div>
              <button
                onClick={() => handleApproveQueued(n)}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Approve & Publish
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
