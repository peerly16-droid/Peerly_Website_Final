import React, { useState } from 'react';
import { AlertCircle, MessageSquare, Send, Sparkles } from 'lucide-react';
import { addDoc, collection, doc, increment, updateDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { apiPost } from '../api';
import { ModuleGraphic } from './Graphics';
import type { Community, SphereComment, SpherePost, UserProfile } from '../types';

interface Props {
  communities: Community[];
  posts: SpherePost[];
  comments: SphereComment[];
  profile: UserProfile | null;
  onRequireSignIn: () => Promise<UserProfile | null>;
}

export const CollegeSphereView: React.FC<Props> = ({
  communities,
  posts,
  comments,
  profile,
  onRequireSignIn,
}) => {
  const [selectedCommId, setSelectedCommId] = useState<string>('all');
  const [showPostForm, setShowPostForm] = useState(false);

  const [communityId, setCommunityId] = useState('');
  const [postType, setPostType] = useState<'question' | 'discussion' | 'team_up'>('question');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const [ragQuestion, setRagQuestion] = useState('');
  const [ragAnswer, setRagAnswer] = useState('');
  const [ragSources, setRagSources] = useState<
    { kind: string; id: string; title: string; relevance: number }[]
  >([]);
  const [ragLoading, setRagLoading] = useState(false);

  const [expandedPostId, setExpandedPostId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [summaries, setSummaries] = useState<Record<string, string>>({});
  const [summarizingId, setSummarizingId] = useState<string | null>(null);

  const visiblePosts =
    selectedCommId === 'all' ? posts : posts.filter((p) => p.communityId === selectedCommId);

  async function handleAskRag(e: React.FormEvent) {
    e.preventDefault();
    if (!ragQuestion.trim()) return;
    const active = profile || (await onRequireSignIn());
    if (!active) return;
    setRagLoading(true);
    setRagAnswer('');
    setRagSources([]);
    try {
      const res = await apiPost<{
        answer: string;
        sources: { kind: string; id: string; title: string; relevance: number }[];
      }>('/api/ai/sphere/rag', { question: ragQuestion });
      setRagAnswer(res.answer);
      setRagSources(res.sources || []);
    } catch (err) {
      setRagAnswer(err instanceof Error ? err.message : 'Could not reach AI assistant.');
    } finally {
      setRagLoading(false);
    }
  }

  async function handleCreatePost(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    const active = profile || (await onRequireSignIn());
    if (!active) return;
    const targetComm = communities.find((c) => c.id === communityId) || communities[0];
    if (!targetComm) {
      setError('No community selected.');
      return;
    }
    if (!title.trim() || !body.trim()) {
      setError('Title and post body are required.');
      return;
    }
    setSubmitting(true);
    try {
      await addDoc(collection(db, 'sphere_posts'), {
        communityId: targetComm.id,
        communityName: targetComm.name,
        postType,
        title: title.trim(),
        body: body.trim(),
        tags: [],
        replyCount: 0,
        ownerId: active.uid,
        ownerName: active.displayName,
        createdAt: new Date().toISOString(),
      });
      setTitle('');
      setBody('');
      setShowPostForm(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'sphere_posts');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAddReply(postId: string) {
    if (!replyText.trim()) return;
    const active = profile || (await onRequireSignIn());
    if (!active) return;
    try {
      await addDoc(collection(db, 'sphere_comments'), {
        postId,
        body: replyText.trim(),
        ownerId: active.uid,
        ownerName: active.displayName,
        createdAt: new Date().toISOString(),
      });
      await updateDoc(doc(db, 'sphere_posts', postId), { replyCount: increment(1) });
      setReplyText('');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'sphere_comments');
    }
  }

  async function handleSummarize(postId: string) {
    const active = profile || (await onRequireSignIn());
    if (!active) return;
    setSummarizingId(postId);
    try {
      const res = await apiPost<{ summary: string }>('/api/ai/sphere/summarize', { postId });
      setSummaries((prev) => ({ ...prev, [postId]: res.summary }));
    } catch (err) {
      setSummaries((prev) => ({
        ...prev,
        [postId]: err instanceof Error ? err.message : 'Summary failed.',
      }));
    } finally {
      setSummarizingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <ModuleGraphic kind="sphere" />
          <div>
            <h1 className="font-serif-display text-3xl tracking-tight">CollegeSphere</h1>
            <p className="text-sm text-muted">
              Ask questions, find hackathon teammates, and get grounded campus answers.
            </p>
          </div>
        </div>
        <button
          onClick={() => setShowPostForm((v) => !v)}
          className="inline-flex items-center justify-center rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-emerald-500"
        >
          {showPostForm ? 'Close Form' : '+ New Post'}
        </button>
      </div>

      {/* Campus RAG Assistant */}
      <div className="surface-card rounded-2xl p-4 space-y-3">
        <div className="flex items-center gap-2 text-xs font-bold text-emerald-700 dark:text-emerald-400">
          <Sparkles className="h-4 w-4" />
          Ask CollegeSphere AI (Grounded in Campus Discussions & Notices)
        </div>
        <form onSubmit={handleAskRag} className="flex gap-2">
          <input
            value={ragQuestion}
            onChange={(e) => setRagQuestion(e.target.value)}
            placeholder="e.g. Where should a 1st year start with ML projects or upcoming hackathons?"
            className="surface-subtle flex-1 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none"
          />
          <button
            type="submit"
            disabled={ragLoading}
            className="rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
          >
            {ragLoading ? 'Thinking...' : 'Ask AI'}
          </button>
        </form>
        {ragAnswer && (
          <div className="surface-subtle rounded-xl p-3.5 space-y-2">
            <p className="whitespace-pre-wrap text-xs leading-relaxed">{ragAnswer}</p>
            {ragSources.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {ragSources.map((s) => (
                  <span
                    key={s.id}
                    className="rounded-md border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-300"
                  >
                    {s.kind}: {s.title} ({s.relevance}%)
                  </span>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {showPostForm && (
        <form onSubmit={handleCreatePost} className="surface-card rounded-2xl p-5 space-y-4">
          {error && (
            <div className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-600 dark:text-rose-300">
              <AlertCircle className="h-4 w-4 shrink-0" />
              {error}
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-muted">Community</label>
              <select
                value={communityId || communities[0]?.id || ''}
                onChange={(e) => setCommunityId(e.target.value)}
                className="surface-subtle w-full rounded-xl px-3 py-2.5 text-sm"
              >
                {communities.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted">Post Type</label>
              <select
                value={postType}
                onChange={(e) => setPostType(e.target.value as 'question' | 'discussion' | 'team_up')}
                className="surface-subtle w-full rounded-xl px-3 py-2.5 text-sm"
              >
                <option value="question">Question</option>
                <option value="team_up">Team Up</option>
                <option value="discussion">Discussion</option>
              </select>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-muted">Title</label>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="What's on your mind?"
              className="surface-subtle w-full rounded-xl px-3.5 py-2.5 text-sm focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-muted">Details</label>
            <textarea
              rows={3}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Share context, skills you're looking for, or links..."
              className="surface-subtle w-full rounded-xl px-3.5 py-2.5 text-sm focus:outline-none"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowPostForm(false)}
              className="surface-subtle rounded-xl px-4 py-2 text-xs font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-emerald-600 px-5 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
            >
              {submitting ? 'Posting...' : 'Publish Post'}
            </button>
          </div>
        </form>
      )}

      {/* Community Filter Pills */}
      <div className="flex flex-wrap gap-2">
        <button
          onClick={() => setSelectedCommId('all')}
          className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
            selectedCommId === 'all'
              ? 'bg-[#14151A] text-white dark:bg-white dark:text-[#14151A]'
              : 'surface-card text-muted hover:opacity-80'
          }`}
        >
          All Communities
        </button>
        {communities.map((c) => (
          <button
            key={c.id}
            onClick={() => setSelectedCommId(c.id)}
            className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
              selectedCommId === c.id
                ? 'bg-emerald-600 text-white'
                : 'surface-card text-muted hover:opacity-80'
            }`}
          >
            {c.name}
          </button>
        ))}
      </div>

      {/* Posts Feed */}
      <div className="space-y-4">
        {visiblePosts.length === 0 ? (
          <div className="surface-card rounded-2xl p-10 text-center text-sm text-muted">
            No discussions here yet. Start a thread!
          </div>
        ) : (
          visiblePosts.map((post) => {
            const postComments = comments.filter((c) => c.postId === post.id);
            const isOpen = expandedPostId === post.id;
            return (
              <div key={post.id} className="surface-card rounded-2xl p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="surface-subtle rounded-md px-2 py-0.5 font-semibold">
                      {post.communityName}
                    </span>
                    <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold uppercase text-emerald-700 dark:text-emerald-300">
                      {post.postType.replace('_', ' ')}
                    </span>
                  </div>
                  <span className="text-[11px] text-muted">By {post.ownerName}</span>
                </div>

                <h3 className="text-base font-bold">{post.title}</h3>
                <p className="whitespace-pre-wrap text-xs leading-relaxed text-muted">{post.body}</p>

                {summaries[post.id] && (
                  <div className="surface-subtle rounded-xl p-3 text-xs whitespace-pre-wrap">
                    <div className="mb-1 font-bold text-emerald-700 dark:text-emerald-300">
                      AI Thread Summary
                    </div>
                    {summaries[post.id]}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-3">
                  <button
                    onClick={() => setExpandedPostId(isOpen ? null : post.id)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-muted hover:opacity-80"
                  >
                    <MessageSquare className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                    {postComments.length || post.replyCount || 0} Replies
                  </button>
                  <button
                    onClick={() => handleSummarize(post.id)}
                    disabled={summarizingId === post.id}
                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300"
                  >
                    <Sparkles className="h-3 w-3" />
                    {summarizingId === post.id ? 'Summarizing...' : 'AI Summarize'}
                  </button>
                </div>

                {isOpen && (
                  <div className="space-y-2.5 border-t border-[var(--border-hairline)] pt-3">
                    {postComments.map((c) => (
                      <div key={c.id} className="surface-subtle rounded-xl px-3 py-2 text-xs">
                        <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                          {c.ownerName}:{' '}
                        </span>
                        <span>{c.body}</span>
                      </div>
                    ))}
                    <div className="flex gap-2">
                      <input
                        value={replyText}
                        onChange={(e) => setReplyText(e.target.value)}
                        placeholder="Write a helpful reply..."
                        className="surface-subtle flex-1 rounded-xl px-3 py-2 text-xs focus:outline-none"
                      />
                      <button
                        onClick={() => handleAddReply(post.id)}
                        className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
                      >
                        <Send className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
