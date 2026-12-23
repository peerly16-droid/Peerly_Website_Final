import React, { useState } from 'react';
import { AlertCircle, Camera, CheckCircle2, Search, Sparkles } from 'lucide-react';
import { addDoc, collection, doc, updateDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { apiPost } from '../api';
import { resizeImageToDataUrl } from '../utils/image';
import { ModuleGraphic } from './Graphics';
import type { MarketplaceListing, UserProfile } from '../types';

interface Props {
  listings: MarketplaceListing[];
  profile: UserProfile | null;
  onRequireSignIn: () => Promise<UserProfile | null>;
}

const CATEGORIES = [
  'All',
  'Textbooks',
  'Electronics',
  'Lab & Drawing',
  'Accessories',
  'Hostel & Daily',
  'Other',
];

export const MarketplaceView: React.FC<Props> = ({ listings, profile, onRequireSignIn }) => {
  const [catFilter, setCatFilter] = useState('All');
  const [search, setSearch] = useState('');
  const [semanticIds, setSemanticIds] = useState<string[] | null>(null);
  const [searchingAi, setSearchingAi] = useState(false);
  const [showForm, setShowForm] = useState(false);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('350');
  const [category, setCategory] = useState('Textbooks');
  const [condition, setCondition] = useState('Good');
  const [contactNote, setContactNote] = useState('');
  const [imageDataUrl, setImageDataUrl] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [embedding, setEmbedding] = useState<number[]>([]);
  const [aiBusy, setAiBusy] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const filtered = listings.filter((item) => {
    if (catFilter !== 'All' && item.category !== catFilter) return false;
    if (semanticIds) return semanticIds.includes(item.id);
    if (search.trim()) {
      const q = search.toLowerCase();
      const hay = `${item.title} ${item.description} ${item.category} ${(item.tags || []).join(' ')}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  async function handleImagePick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setImageDataUrl(await resizeImageToDataUrl(file));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load image.');
    }
  }

  async function handleAiAssist() {
    setError('');
    const active = profile || (await onRequireSignIn());
    if (!active) return;
    if (!imageDataUrl && !description.trim() && !title.trim()) {
      setError('Add a photo or brief note first for AI to assist.');
      return;
    }
    setAiBusy(true);
    try {
      const res = await apiPost<{
        title?: string;
        description?: string;
        category?: string;
        condition?: string;
        suggestedPriceInr?: number;
        tags?: string[];
        embedding?: number[];
      }>('/api/ai/marketplace/assist', { notes: `${title} ${description}`.trim(), imageDataUrl });
      if (res.title) setTitle(res.title);
      if (res.description) setDescription(res.description);
      if (res.category && CATEGORIES.includes(res.category)) setCategory(res.category);
      if (res.condition) setCondition(res.condition);
      if (res.suggestedPriceInr) setPrice(String(res.suggestedPriceInr));
      if (Array.isArray(res.tags)) setTags(res.tags);
      if (Array.isArray(res.embedding)) setEmbedding(res.embedding);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI assist failed.');
    } finally {
      setAiBusy(false);
    }
  }

  async function handleSemanticSearch() {
    if (!search.trim()) {
      setSemanticIds(null);
      return;
    }
    const active = profile || (await onRequireSignIn());
    if (!active) return;
    setSearchingAi(true);
    try {
      const res = await apiPost<{ ranked: { id: string; score: number }[] }>(
        '/api/ai/marketplace/search',
        { query: search }
      );
      setSemanticIds(res.ranked.map((r) => r.id));
    } catch {
      setSemanticIds(null);
    } finally {
      setSearchingAi(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    const active = profile || (await onRequireSignIn());
    if (!active) return;
    if (!title.trim() || !description.trim()) {
      setError('Title and description are required.');
      return;
    }
    setSubmitting(true);
    try {
      await addDoc(collection(db, 'marketplace_listings'), {
        title: title.trim(),
        description: description.trim(),
        price: Math.max(0, Number(price) || 0),
        category,
        condition,
        contactNote: contactNote.trim() || 'In-person campus meetup',
        imageDataUrl,
        tags,
        embedding,
        status: 'available',
        ownerId: active.uid,
        ownerName: active.displayName,
        createdAt: new Date().toISOString(),
      });
      setTitle('');
      setDescription('');
      setContactNote('');
      setImageDataUrl('');
      setTags([]);
      setEmbedding([]);
      setShowForm(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'marketplace_listings');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleMarkSold(item: MarketplaceListing) {
    try {
      await updateDoc(doc(db, 'marketplace_listings', item.id), { status: 'sold' });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `marketplace_listings/${item.id}`);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <ModuleGraphic kind="marketplace" />
          <div>
            <h1 className="font-serif-display text-3xl tracking-tight">Peer Marketplace</h1>
            <p className="text-sm text-muted">
              Pre-owned textbooks, calculators & campus gear. Direct in-person exchange.
            </p>
          </div>
        </div>
        <button
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center justify-center rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-indigo-500"
        >
          {showForm ? 'Close Form' : '+ List an Item'}
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleSubmit} className="surface-card rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold">New Campus Listing</h2>
            <button
              type="button"
              onClick={handleAiAssist}
              disabled={aiBusy}
              className="inline-flex items-center gap-2 rounded-xl border border-indigo-500/35 bg-indigo-500/10 px-3.5 py-2 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-500/20 disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {aiBusy ? 'Drafting...' : 'AI Draft Title & Price Hint'}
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
                  placeholder="e.g. Data Structures Textbook (C/C++)"
                  className="surface-subtle w-full rounded-xl px-3.5 py-2.5 text-sm focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted">Price (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    className="surface-subtle w-full rounded-xl px-3 py-2.5 text-sm focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="surface-subtle w-full rounded-xl px-2.5 py-2.5 text-xs"
                  >
                    {CATEGORIES.filter((c) => c !== 'All').map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted">Condition</label>
                  <select
                    value={condition}
                    onChange={(e) => setCondition(e.target.value)}
                    className="surface-subtle w-full rounded-xl px-2.5 py-2.5 text-xs"
                  >
                    <option value="Like New">Like New</option>
                    <option value="Good">Good</option>
                    <option value="Used">Used</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-muted">
                  Meetup / Contact Note
                </label>
                <input
                  value={contactNote}
                  onChange={(e) => setContactNote(e.target.value)}
                  placeholder="e.g. Meet near Block B after 4 PM"
                  className="surface-subtle w-full rounded-xl px-3.5 py-2.5 text-sm focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-muted">Description</label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Edition, condition, accessories included..."
                  className="surface-subtle w-full rounded-xl px-3.5 py-2.5 text-sm focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-muted">Photo</label>
                <label className="surface-subtle flex cursor-pointer items-center justify-between rounded-xl border-dashed px-3.5 py-2.5 text-xs hover:border-indigo-500">
                  <span className="flex items-center gap-2">
                    <Camera className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                    {imageDataUrl ? 'Photo attached (click to change)' : 'Upload product photo'}
                  </span>
                  <input type="file" accept="image/*" onChange={handleImagePick} className="hidden" />
                </label>
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-1">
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
              className="rounded-xl bg-indigo-600 px-5 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
            >
              {submitting ? 'Listing...' : 'Publish Listing'}
            </button>
          </div>
        </form>
      )}

      {/* Search & Category Bar */}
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
        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-muted" />
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                if (!e.target.value.trim()) setSemanticIds(null);
              }}
              placeholder="Try 'coding book' or 'calculator'..."
              className="surface-subtle w-full rounded-xl py-2 pl-8 pr-3 text-xs focus:outline-none"
            />
          </div>
          <button
            onClick={handleSemanticSearch}
            disabled={searchingAi}
            className="inline-flex items-center gap-1 rounded-xl border border-indigo-500/35 bg-indigo-500/10 px-3 py-2 text-xs font-semibold text-indigo-700 dark:text-indigo-300"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {searchingAi ? '...' : 'AI Search'}
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="surface-card rounded-2xl p-10 text-center text-sm text-muted">
          No marketplace listings match yet. List your unused textbooks or gadgets!
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((item) => (
            <div
              key={item.id}
              className="surface-card flex flex-col justify-between rounded-2xl p-4 transition hover:border-indigo-500/40"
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
                  <span className="surface-subtle rounded-md px-2 py-0.5 text-[11px] font-medium text-muted">
                    {item.category} · {item.condition}
                  </span>
                  <span className="font-mono text-base font-bold text-indigo-600 dark:text-indigo-400">
                    ₹{item.price}
                  </span>
                </div>
                <h3 className="mt-2.5 text-base font-bold">{item.title}</h3>
                <p className="mt-1 line-clamp-2 text-xs text-muted">{item.description}</p>
                {item.contactNote && (
                  <p className="surface-subtle mt-2.5 rounded-lg px-2.5 py-1.5 text-[11px] text-muted">
                    Exchange: {item.contactNote}
                  </p>
                )}
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-[var(--border-hairline)] pt-3">
                <span className="text-[11px] text-muted">
                  Seller: {item.ownerName}
                  {item.status === 'sold' && ' · Sold'}
                </span>
                {profile?.uid === item.ownerId && item.status === 'available' && (
                  <button
                    onClick={() => handleMarkSold(item)}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300"
                  >
                    <CheckCircle2 className="h-3 w-3" />
                    Mark Sold
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
