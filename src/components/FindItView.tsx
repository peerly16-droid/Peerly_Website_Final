import React, { useState } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  MapPin,
  Search,
  Sparkles,
  Tag,
  X,
} from 'lucide-react';
import { addDoc, collection, doc, updateDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { apiPost } from '../api';
import { resizeImageToDataUrl } from '../utils/image';
import { ModuleGraphic } from './Graphics';
import type { FindItMatch, LostFoundItem, UserProfile } from '../types';

interface Props {
  items: LostFoundItem[];
  profile: UserProfile | null;
  onRequireSignIn: () => Promise<UserProfile | null>;
}

const CATEGORIES = [
  'All',
  'ID Card',
  'Electronics',
  'Books & Notes',
  'Accessories',
  'Bottles & Bags',
  'Keys & Wallet',
  'Other',
];

export const FindItView: React.FC<Props> = ({ items, profile, onRequireSignIn }) => {
  const [tab, setTab] = useState<'all' | 'lost' | 'found'>('all');
  const [catFilter, setCatFilter] = useState('All');
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);

  const [type, setType] = useState<'lost' | 'found'>('found');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Electronics');
  const [location, setLocation] = useState('');
  const [dateOccurred, setDateOccurred] = useState(() => new Date().toISOString().slice(0, 10));
  const [imageDataUrl, setImageDataUrl] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [embedding, setEmbedding] = useState<number[]>([]);
  const [aiBusy, setAiBusy] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const [matchingItem, setMatchingItem] = useState<LostFoundItem | null>(null);
  const [matches, setMatches] = useState<FindItMatch[]>([]);
  const [matchDisclaimer, setMatchDisclaimer] = useState('');
  const [matchLoading, setMatchLoading] = useState(false);

  const filtered = items.filter((item) => {
    if (tab !== 'all' && item.type !== tab) return false;
    if (catFilter !== 'All' && item.category !== catFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      const hay = `${item.title} ${item.description} ${item.location} ${(item.tags || []).join(' ')}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  async function handleImagePick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    try {
      setImageDataUrl(await resizeImageToDataUrl(file));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load image.');
    }
  }

  async function handleAiAnalyze() {
    setError('');
    const active = profile || (await onRequireSignIn());
    if (!active) return;
    if (!imageDataUrl && !description.trim()) {
      setError('Upload a photo or write a short note first for AI to draft.');
      return;
    }
    setAiBusy(true);
    try {
      const res = await apiPost<{
        title?: string;
        description?: string;
        category?: string;
        tags?: string[];
        embedding?: number[];
      }>('/api/ai/findit/analyze', { imageDataUrl, notes: description, type });
      if (res.title) setTitle(res.title);
      if (res.description) setDescription(res.description);
      if (res.category && CATEGORIES.includes(res.category)) setCategory(res.category);
      if (Array.isArray(res.tags)) setTags(res.tags);
      if (Array.isArray(res.embedding)) setEmbedding(res.embedding);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI analysis failed.');
    } finally {
      setAiBusy(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    const active = profile || (await onRequireSignIn());
    if (!active) return;
    if (!title.trim() || !description.trim() || !location.trim()) {
      setError('Please fill in title, description, and campus location.');
      return;
    }
    setSubmitting(true);
    try {
      await addDoc(collection(db, 'lost_found_items'), {
        type,
        title: title.trim(),
        description: description.trim(),
        category,
        location: location.trim(),
        dateOccurred,
        imageDataUrl,
        tags,
        embedding,
        status: 'open',
        ownerId: active.uid,
        ownerName: active.displayName,
        createdAt: new Date().toISOString(),
      });
      setTitle('');
      setDescription('');
      setLocation('');
      setImageDataUrl('');
      setTags([]);
      setEmbedding([]);
      setShowForm(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'lost_found_items');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleFindMatches(item: LostFoundItem) {
    const active = profile || (await onRequireSignIn());
    if (!active) return;
    setMatchingItem(item);
    setMatches([]);
    setMatchDisclaimer('');
    setMatchLoading(true);
    try {
      const res = await apiPost<{ matches: FindItMatch[]; disclaimer: string }>(
        '/api/ai/findit/match',
        { itemId: item.id }
      );
      setMatches(res.matches || []);
      setMatchDisclaimer(res.disclaimer || '');
    } catch (err) {
      setMatchDisclaimer(err instanceof Error ? err.message : 'Could not run AI matching.');
    } finally {
      setMatchLoading(false);
    }
  }

  async function handleMarkResolved(item: LostFoundItem) {
    try {
      await updateDoc(doc(db, 'lost_found_items', item.id), { status: 'resolved' });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `lost_found_items/${item.id}`);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <ModuleGraphic kind="findit" />
          <div>
            <h1 className="font-serif-display text-3xl tracking-tight">FindIT</h1>
            <p className="text-sm text-muted">
              Report lost or found belongings. AI ranks matches; ownership is always verified in person.
            </p>
          </div>
        </div>
        <button
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center justify-center rounded-xl bg-[#D95D39] px-4 py-2.5 text-xs font-semibold text-white shadow-sm hover:opacity-90"
        >
          {showForm ? 'Close Form' : '+ Report Lost / Found'}
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleSubmit} className="surface-card rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="surface-subtle inline-flex rounded-xl p-1">
              {(['found', 'lost'] as const).map((t) => (
                <button
                  type="button"
                  key={t}
                  onClick={() => setType(t)}
                  className={`rounded-lg px-4 py-1.5 text-xs font-semibold uppercase tracking-wide transition ${
                    type === t
                      ? t === 'found'
                        ? 'bg-emerald-600 text-white'
                        : 'bg-rose-600 text-white'
                      : 'text-muted'
                  }`}
                >
                  {t === 'found' ? 'I Found Something' : 'I Lost Something'}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={handleAiAnalyze}
              disabled={aiBusy}
              className="inline-flex items-center gap-2 rounded-xl border border-[#D95D39]/40 bg-[#D95D39]/10 px-3.5 py-2 text-xs font-semibold text-[#D95D39] hover:bg-[#D95D39]/20 disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {aiBusy ? 'Analyzing...' : 'AI Draft from Photo / Notes'}
            </button>
          </div>

          {error && (
            <div className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-600 dark:text-rose-300">
              <AlertCircle className="h-4 w-4 shrink-0" />
              {error}
            </div>
          )}

          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-muted">Item Title</label>
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Black Casio Scientific Calculator"
                  className="surface-subtle w-full rounded-xl px-3.5 py-2.5 text-sm focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="surface-subtle w-full rounded-xl px-3 py-2.5 text-sm"
                  >
                    {CATEGORIES.filter((c) => c !== 'All').map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted">Date</label>
                  <input
                    type="date"
                    value={dateOccurred}
                    onChange={(e) => setDateOccurred(e.target.value)}
                    className="surface-subtle w-full rounded-xl px-3 py-2.5 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-muted">Campus Location</label>
                <input
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="e.g. Block A Library, Canteen, LH-204"
                  className="surface-subtle w-full rounded-xl px-3.5 py-2.5 text-sm focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-muted">
                  Description / Distinguishing Marks
                </label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Color, brand, stickers, or any quick note..."
                  className="surface-subtle w-full rounded-xl px-3.5 py-2.5 text-sm focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-muted">Photo (Optional)</label>
                <label className="surface-subtle flex cursor-pointer items-center justify-between rounded-xl border-dashed px-3.5 py-2.5 text-xs hover:border-[#D95D39]">
                  <span className="flex items-center gap-2">
                    <Camera className="h-4 w-4 text-[#D95D39]" />
                    {imageDataUrl ? 'Photo attached (click to change)' : 'Upload item photo'}
                  </span>
                  <input type="file" accept="image/*" onChange={handleImagePick} className="hidden" />
                </label>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-1">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="surface-subtle rounded-xl px-4 py-2 text-xs font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-[#D95D39] px-5 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
            >
              {submitting ? 'Publishing...' : 'Publish Report'}
            </button>
          </div>
        </form>
      )}

      {/* Filter Bar */}
      <div className="surface-card flex flex-col gap-3 rounded-2xl p-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          {(['all', 'lost', 'found'] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize transition ${
                tab === t
                  ? 'bg-[#14151A] text-white dark:bg-white dark:text-[#14151A]'
                  : 'text-muted hover:opacity-80'
              }`}
            >
              {t}
            </button>
          ))}
          <select
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value)}
            className="surface-subtle rounded-lg px-2.5 py-1.5 text-xs focus:outline-none"
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-muted" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search items or locations..."
            className="surface-subtle w-full rounded-xl py-2 pl-8 pr-3 text-xs focus:outline-none"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="surface-card rounded-2xl p-10 text-center text-sm text-muted">
          No FindIT reports match your filter yet. Be the first to report a lost or found item!
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((item) => (
            <div
              key={item.id}
              className="surface-card flex flex-col justify-between rounded-2xl p-4 transition hover:border-[#D95D39]/40"
            >
              <div>
                {item.imageDataUrl && (
                  <img
                    src={item.imageDataUrl}
                    alt={item.title}
                    className="mb-3 h-40 w-full rounded-xl object-cover border border-[var(--border-hairline)]"
                  />
                )}
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase ${
                      item.type === 'found'
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                    }`}
                  >
                    {item.type}
                  </span>
                  <span className="text-[11px] text-muted">{item.category}</span>
                </div>
                <h3 className="mt-2.5 text-base font-bold">{item.title}</h3>
                <p className="mt-1 line-clamp-2 text-xs text-muted">{item.description}</p>
                <div className="mt-3 flex items-center gap-1.5 text-xs">
                  <MapPin className="h-3.5 w-3.5 text-[#D95D39]" />
                  <span>{item.location}</span>
                  <span className="text-muted">·</span>
                  <span className="text-muted">{item.dateOccurred}</span>
                </div>
                {item.tags && item.tags.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {item.tags.slice(0, 4).map((tag) => (
                      <span
                        key={tag}
                        className="surface-subtle inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] text-muted"
                      >
                        <Tag className="h-2.5 w-2.5" />
                        {tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-[var(--border-hairline)] pt-3">
                <span className="text-[11px] text-muted">
                  By {item.ownerName}
                  {item.status === 'resolved' && ' · Resolved'}
                </span>
                <div className="flex items-center gap-2">
                  {item.status === 'open' && (
                    <button
                      onClick={() => handleFindMatches(item)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#D95D39]/35 bg-[#D95D39]/10 px-2.5 py-1 text-[11px] font-semibold text-[#D95D39] hover:bg-[#D95D39]/20"
                    >
                      <Sparkles className="h-3 w-3" />
                      AI Match
                    </button>
                  )}
                  {profile?.uid === item.ownerId && item.status === 'open' && (
                    <button
                      onClick={() => handleMarkResolved(item)}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300"
                    >
                      <CheckCircle2 className="h-3 w-3" />
                      Resolve
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {matchingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="surface-card w-full max-w-lg rounded-2xl p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold">
                  AI Match Candidates for “{matchingItem.title}”
                </h3>
                <p className="text-xs text-muted">
                  Comparing against open {matchingItem.type === 'lost' ? 'found' : 'lost'} reports
                </p>
              </div>
              <button
                onClick={() => setMatchingItem(null)}
                className="surface-subtle rounded-lg p-1 text-muted"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3 max-h-80 overflow-y-auto">
              {matchLoading ? (
                <p className="py-6 text-center text-xs text-[#D95D39]">
                  Running multimodal similarity ranking...
                </p>
              ) : matches.length === 0 ? (
                <p className="py-6 text-center text-xs text-muted">
                  No opposite-type open reports found yet.
                </p>
              ) : (
                matches.map((m) => (
                  <div
                    key={m.id}
                    className="surface-subtle flex items-start gap-3 rounded-xl p-3"
                  >
                    {m.imageDataUrl && (
                      <img
                        src={m.imageDataUrl}
                        alt={m.title}
                        className="h-14 w-14 rounded-lg object-cover shrink-0"
                      />
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-semibold">{m.title}</span>
                        <span className="shrink-0 rounded-full bg-[#D95D39]/15 px-2 py-0.5 text-[10px] font-semibold text-[#D95D39]">
                          {m.confidence} · {m.score}%
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-muted line-clamp-2">{m.description}</p>
                      <p className="mt-1 text-[11px] text-muted">
                        {m.location} · {m.dateOccurred} · By {m.ownerName}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>

            {matchDisclaimer && (
              <p className="mt-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-200">
                {matchDisclaimer}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
