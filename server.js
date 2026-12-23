import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import admin from 'firebase-admin';
import { getFirestore } from 'firebase-admin/firestore';
import { GoogleGenAI } from '@google/genai';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const firebaseConfig = JSON.parse(
  fs.readFileSync(path.join(__dirname, 'firebase-applet-config.json'), 'utf8')
);

const SUPER_ADMIN_EMAIL = 'peerly16@gmail.com';

const adminApp = admin.apps.length
  ? admin.app()
  : admin.initializeApp({ projectId: firebaseConfig.projectId });

const db = getFirestore(adminApp, firebaseConfig.firestoreDatabaseId);

const app = express();
app.use(express.json({ limit: '6mb' }));
app.use(express.static(path.join(__dirname, 'public')));
app.use(express.static(path.join(__dirname, 'dist')));

function getGenAI() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    const err = new Error('GEMINI_API_KEY is not configured on the server.');
    err.status = 503;
    throw err;
  }
  return new GoogleGenAI({ apiKey });
}

function cosineSimilarity(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length === 0 || a.length !== b.length) {
    return 0;
  }
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

async function generateEmbedding(text) {
  const ai = getGenAI();
  const res = await ai.models.embedContent({
    model: 'text-embedding-004',
    contents: text.slice(0, 4000),
  });
  return res.embeddings?.[0]?.values || [];
}

function parseJsonResponse(rawText) {
  const cleaned = rawText
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  return JSON.parse(cleaned);
}

async function resolveRole(email) {
  const normalized = (email || '').trim().toLowerCase();
  if (normalized === SUPER_ADMIN_EMAIL) return 'super_admin';
  const inviteSnap = await db.collection('admin_invites').doc(normalized).get();
  if (inviteSnap.exists) return 'admin';
  return 'student';
}

async function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  try {
    const decoded = await admin.auth().verifyIdToken(token);
    const email = (decoded.email || '').trim().toLowerCase();
    if (!email.endsWith('@gmail.com')) {
      return res.status(403).json({
        error: 'Only @gmail.com accounts are permitted on Peerly right now.',
      });
    }
    req.user = {
      uid: decoded.uid,
      email,
      name: decoded.name || email.split('@')[0],
      picture: decoded.picture || '',
      role: await resolveRole(email),
    };
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired session token.' });
  }
}

async function seedDefaultCommunitiesIfEmpty(ownerId) {
  const snap = await db.collection('communities').limit(1).get();
  if (!snap.empty) return;
  const now = new Date().toISOString();
  const defaults = [
    {
      name: 'AI & ML Lab',
      slug: 'ai-ml-lab',
      description: 'Projects, Kaggle, Gemini experiments, and beginner ML roadmaps for PSIT students.',
      category: 'Technical',
    },
    {
      name: 'Hackathons & Teams',
      slug: 'hackathons-teams',
      description: 'Find frontend, backend, AI, and design teammates for upcoming hackathons.',
      category: 'Collaboration',
    },
    {
      name: 'Placements & DSA',
      slug: 'placements-dsa',
      description: 'Coding prep, aptitude resources, interview experiences, and resume reviews.',
      category: 'Career',
    },
    {
      name: 'PSIT Campus Life',
      slug: 'psit-campus-life',
      description: 'Clubs, events, hostel tips, and general campus discussions.',
      category: 'Campus',
    },
  ];
  const batch = db.batch();
  for (const c of defaults) {
    const ref = db.collection('communities').doc(c.slug);
    batch.set(ref, { ...c, ownerId, createdAt: now });
  }
  await batch.commit();
}

// Public read-only preview for visitors before sign-in
app.get('/api/public-preview', async (_req, res) => {
  try {
    const [itemsSnap, marketSnap, commSnap, postsSnap, noticesSnap] = await Promise.all([
      db.collection('lost_found_items').orderBy('createdAt', 'desc').limit(6).get(),
      db.collection('marketplace_listings').orderBy('createdAt', 'desc').limit(6).get(),
      db.collection('communities').limit(12).get(),
      db.collection('sphere_posts').orderBy('createdAt', 'desc').limit(6).get(),
      db.collection('notices').where('status', '==', 'published').orderBy('createdAt', 'desc').limit(6).get(),
    ]);
    const strip = (doc) => {
      const d = doc.data();
      delete d.embedding;
      delete d.ownerEmail;
      return { id: doc.id, ...d };
    };
    res.json({
      lostFound: itemsSnap.docs.map(strip),
      marketplace: marketSnap.docs.map(strip),
      communities: commSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
      posts: postsSnap.docs.map(strip),
      notices: noticesSnap.docs.map(strip),
    });
  } catch (err) {
    console.error('public-preview error:', err);
    res.json({ lostFound: [], marketplace: [], communities: [], posts: [], notices: [] });
  }
});

// Sync authenticated Gmail user profile & role
app.post('/api/auth/sync-profile', requireAuth, async (req, res) => {
  try {
    const { uid, email, name, picture, role } = req.user;
    const userRef = db.collection('users').doc(uid);
    const snap = await userRef.get();
    const now = new Date().toISOString();
    let profile;
    if (!snap.exists) {
      profile = {
        uid,
        email,
        displayName: name,
        photoURL: picture,
        branch: req.body?.branch || 'CSE (AI)',
        year: req.body?.year || '1st Year',
        collegeSerialNo: '',
        verificationStatus: 'gmail_verified',
        role,
        createdAt: now,
      };
      await userRef.set(profile);
    } else {
      const existing = snap.data();
      profile = {
        ...existing,
        email,
        displayName: existing.displayName || name,
        photoURL: picture || existing.photoURL || '',
        role,
      };
      await userRef.update({ role, photoURL: profile.photoURL });
    }
    await seedDefaultCommunitiesIfEmpty(uid);
    res.json({ profile });
  } catch (err) {
    console.error('sync-profile error:', err);
    res.status(500).json({ error: 'Failed to sync user profile.' });
  }
});

// Super Admin: grant or revoke admin access by Gmail
app.post('/api/admin/manage', requireAuth, async (req, res) => {
  if (req.user.email !== SUPER_ADMIN_EMAIL) {
    return res.status(403).json({ error: 'Only the Super Admin (peerly16@gmail.com) can manage admins.' });
  }
  const targetEmail = String(req.body?.email || '').trim().toLowerCase();
  const action = req.body?.action === 'revoke' ? 'revoke' : 'grant';
  if (!targetEmail.endsWith('@gmail.com') || targetEmail.length < 11) {
    return res.status(400).json({ error: 'Please enter a valid @gmail.com address.' });
  }
  if (targetEmail === SUPER_ADMIN_EMAIL) {
    return res.status(400).json({ error: 'Super Admin role cannot be modified.' });
  }
  try {
    const inviteRef = db.collection('admin_invites').doc(targetEmail);
    if (action === 'grant') {
      await inviteRef.set({
        email: targetEmail,
        grantedBy: req.user.email,
        createdAt: new Date().toISOString(),
      });
    } else {
      await inviteRef.delete();
    }
    const usersSnap = await db.collection('users').where('email', '==', targetEmail).get();
    const batch = db.batch();
    usersSnap.docs.forEach((doc) => {
      batch.update(doc.ref, { role: action === 'grant' ? 'admin' : 'student' });
    });
    if (!usersSnap.empty) await batch.commit();
    res.json({ ok: true, email: targetEmail, action });
  } catch (err) {
    console.error('admin/manage error:', err);
    res.status(500).json({ error: 'Failed to update admin access.' });
  }
});

// AI 1: FindIT Multimodal Image + Text Analysis & Embedding
app.post('/api/ai/findit/analyze', requireAuth, async (req, res) => {
  try {
    const ai = getGenAI();
    const { imageDataUrl, notes, type } = req.body || {};
    const parts = [];
    if (imageDataUrl && typeof imageDataUrl === 'string' && imageDataUrl.includes(',')) {
      const [meta, base64] = imageDataUrl.split(',');
      const mimeType = meta.match(/data:(.*?);/)?.[1] || 'image/jpeg';
      parts.push({ inlineData: { mimeType, data: base64 } });
    }
    parts.push({
      text: `You are helping a PSIT Kanpur student report a ${type === 'found' ? 'found' : 'lost'} campus item on FindIT.
User notes: "${notes || 'No extra notes provided'}"
Return ONLY valid JSON with:
{
  "title": "concise 3-6 word item title",
  "description": "clear 1-2 sentence objective description of color, brand, distinguishing marks",
  "category": "one of: ID Card, Electronics, Books & Notes, Accessories, Bottles & Bags, Keys & Wallet, Other",
  "tags": ["3 to 6 short lowercase search tags"]
}`,
    });
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: parts,
    });
    const parsed = parseJsonResponse(response.text || '{}');
    const embedText = `${parsed.title || ''} ${parsed.description || ''} ${(parsed.tags || []).join(' ')} ${notes || ''}`;
    const embedding = await generateEmbedding(embedText);
    res.json({ ...parsed, embedding });
  } catch (err) {
    console.error('findit/analyze error:', err);
    res.status(err.status || 500).json({ error: err.message || 'AI analysis failed.' });
  }
});

// AI 2: FindIT Ranked Matching (opposite type: lost <-> found)
app.post('/api/ai/findit/match', requireAuth, async (req, res) => {
  try {
    const { itemId } = req.body || {};
    if (!itemId) return res.status(400).json({ error: 'itemId is required.' });
    const targetSnap = await db.collection('lost_found_items').doc(itemId).get();
    if (!targetSnap.exists) return res.status(404).json({ error: 'Item not found.' });
    const target = targetSnap.data();
    const oppositeType = target.type === 'lost' ? 'found' : 'lost';

    let targetEmbedding = target.embedding;
    if (!Array.isArray(targetEmbedding) || targetEmbedding.length === 0) {
      targetEmbedding = await generateEmbedding(
        `${target.title} ${target.description} ${(target.tags || []).join(' ')} ${target.location}`
      );
      await targetSnap.ref.update({ embedding: targetEmbedding });
    }

    const candidatesSnap = await db
      .collection('lost_found_items')
      .where('type', '==', oppositeType)
      .where('status', '==', 'open')
      .limit(40)
      .get();

    const scored = [];
    for (const doc of candidatesSnap.docs) {
      const c = doc.data();
      let emb = c.embedding;
      if (!Array.isArray(emb) || emb.length === 0) {
        emb = await generateEmbedding(`${c.title} ${c.description} ${(c.tags || []).join(' ')} ${c.location}`);
      }
      const vecScore = cosineSimilarity(targetEmbedding, emb);
      const catBonus = c.category === target.category ? 0.12 : 0;
      const locBonus =
        c.location && target.location && c.location.toLowerCase() === target.location.toLowerCase() ? 0.08 : 0;
      const finalScore = Math.min(0.99, Math.max(0, vecScore + catBonus + locBonus));
      scored.push({
        id: doc.id,
        title: c.title,
        description: c.description,
        category: c.category,
        location: c.location,
        dateOccurred: c.dateOccurred,
        imageDataUrl: c.imageDataUrl || '',
        ownerName: c.ownerName,
        score: Math.round(finalScore * 100),
        confidence: finalScore >= 0.65 ? 'Top Match' : finalScore >= 0.42 ? 'Possible Match' : 'Low',
      });
    }
    scored.sort((a, b) => b.score - a.score);
    res.json({
      matches: scored.slice(0, 5),
      disclaimer: 'AI suggestions are ranked candidates only. Ownership must always be verified in person.',
    });
  } catch (err) {
    console.error('findit/match error:', err);
    res.status(err.status || 500).json({ error: err.message || 'AI matching failed.' });
  }
});

// AI 3: Marketplace Listing Assistant & Embedding
app.post('/api/ai/marketplace/assist', requireAuth, async (req, res) => {
  try {
    const ai = getGenAI();
    const { notes, imageDataUrl } = req.body || {};
    const parts = [];
    if (imageDataUrl && typeof imageDataUrl === 'string' && imageDataUrl.includes(',')) {
      const [meta, base64] = imageDataUrl.split(',');
      const mimeType = meta.match(/data:(.*?);/)?.[1] || 'image/jpeg';
      parts.push({ inlineData: { mimeType, data: base64 } });
    }
    parts.push({
      text: `You are helping a PSIT Kanpur student list a pre-owned campus item on Peer Marketplace.
Notes: "${notes || 'Student item'}"
Return ONLY valid JSON:
{
  "title": "clear 3-7 word listing title",
  "description": "helpful 2-sentence campus listing description mentioning condition & use case",
  "category": "one of: Textbooks, Electronics, Lab & Drawing, Accessories, Hostel & Daily, Other",
  "condition": "one of: Like New, Good, Used",
  "suggestedPriceInr": 300,
  "tags": ["3 to 5 search tags"]
}`,
    });
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: parts,
    });
    const parsed = parseJsonResponse(response.text || '{}');
    const embedding = await generateEmbedding(
      `${parsed.title || ''} ${parsed.description || ''} ${parsed.category || ''} ${(parsed.tags || []).join(' ')}`
    );
    res.json({ ...parsed, embedding });
  } catch (err) {
    console.error('marketplace/assist error:', err);
    res.status(err.status || 500).json({ error: err.message || 'Marketplace AI assist failed.' });
  }
});

// AI 4: Marketplace Semantic Search
app.post('/api/ai/marketplace/search', requireAuth, async (req, res) => {
  try {
    const queryText = String(req.body?.query || '').trim();
    if (!queryText) return res.status(400).json({ error: 'Search query is required.' });
    const qEmb = await generateEmbedding(queryText);
    const snap = await db.collection('marketplace_listings').where('status', '==', 'available').limit(50).get();
    const ranked = [];
    for (const doc of snap.docs) {
      const d = doc.data();
      let emb = d.embedding;
      if (!Array.isArray(emb) || emb.length === 0) {
        emb = await generateEmbedding(`${d.title} ${d.description} ${d.category}`);
      }
      const sim = cosineSimilarity(qEmb, emb);
      ranked.push({ id: doc.id, score: Math.round(sim * 100) });
    }
    ranked.sort((a, b) => b.score - a.score);
    res.json({ ranked: ranked.filter((r) => r.score >= 30).slice(0, 12) });
  } catch (err) {
    console.error('marketplace/search error:', err);
    res.status(err.status || 500).json({ error: err.message || 'Semantic search failed.' });
  }
});

// AI 5: CollegeSphere RAG Q&A
app.post('/api/ai/sphere/rag', requireAuth, async (req, res) => {
  try {
    const ai = getGenAI();
    const question = String(req.body?.question || '').trim();
    if (!question) return res.status(400).json({ error: 'Question is required.' });
    const qEmb = await generateEmbedding(question);

    const [postsSnap, noticesSnap] = await Promise.all([
      db.collection('sphere_posts').orderBy('createdAt', 'desc').limit(30).get(),
      db.collection('notices').where('status', '==', 'published').orderBy('createdAt', 'desc').limit(15).get(),
    ]);

    const sources = [];
    for (const doc of postsSnap.docs) {
      const p = doc.data();
      const emb = Array.isArray(p.embedding) && p.embedding.length
        ? p.embedding
        : await generateEmbedding(`${p.title} ${p.body}`);
      sources.push({
        kind: 'CollegeSphere Post',
        id: doc.id,
        title: p.title,
        snippet: p.body.slice(0, 350),
        score: cosineSimilarity(qEmb, emb),
      });
    }
    for (const doc of noticesSnap.docs) {
      const n = doc.data();
      const emb = await generateEmbedding(`${n.title} ${n.summary}`);
      sources.push({
        kind: 'Smart Notice',
        id: doc.id,
        title: n.title,
        snippet: `${n.summary} (Deadline: ${n.deadline || 'Not specified'})`,
        score: cosineSimilarity(qEmb, emb),
      });
    }

    sources.sort((a, b) => b.score - a.score);
    const topSources = sources.slice(0, 4);
    const contextBlock = topSources
      .map((s, idx) => `[Source ${idx + 1} - ${s.kind}: "${s.title}"]\n${s.snippet}`)
      .join('\n\n');

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: `You are Peerly's CollegeSphere AI assistant for PSIT Kanpur students.
Answer the student's question clearly and concisely, grounded in the campus sources below when relevant. If the sources don't cover it, give helpful general academic/campus guidance and clearly note what came from campus posts vs general advice.

Campus Sources:
${contextBlock || 'No prior campus posts yet.'}

Student Question: "${question}"`,
    });

    res.json({
      answer: response.text || 'No answer generated.',
      sources: topSources.map(({ kind, id, title, score }) => ({
        kind,
        id,
        title,
        relevance: Math.round(score * 100),
      })),
    });
  } catch (err) {
    console.error('sphere/rag error:', err);
    res.status(err.status || 500).json({ error: err.message || 'RAG assistant failed.' });
  }
});

// AI 6: CollegeSphere Thread Summary
app.post('/api/ai/sphere/summarize', requireAuth, async (req, res) => {
  try {
    const ai = getGenAI();
    const { postId } = req.body || {};
    if (!postId) return res.status(400).json({ error: 'postId is required.' });
    const [postSnap, commentsSnap] = await Promise.all([
      db.collection('sphere_posts').doc(postId).get(),
      db.collection('sphere_comments').where('postId', '==', postId).orderBy('createdAt', 'asc').get(),
    ]);
    if (!postSnap.exists) return res.status(404).json({ error: 'Post not found.' });
    const post = postSnap.data();
    const commentsText = commentsSnap.docs.map((d) => `- ${d.data().ownerName}: ${d.data().body}`).join('\n');

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: `Summarize this PSIT student discussion into 3 crisp bullet takeaways:\nTitle: ${post.title}\nPost: ${post.body}\nReplies:\n${commentsText || 'No replies yet.'}`,
    });
    res.json({ summary: response.text || '' });
  } catch (err) {
    console.error('sphere/summarize error:', err);
    res.status(err.status || 500).json({ error: err.message || 'Summarization failed.' });
  }
});

// AI 7: Smart Notices Extraction from Text, PDF, or Image (Admin / Super Admin only)
app.post('/api/ai/notices/extract', requireAuth, async (req, res) => {
  if (req.user.role !== 'admin' && req.user.role !== 'super_admin') {
    return res.status(403).json({ error: 'Admin access required.' });
  }
  try {
    const ai = getGenAI();
    const rawText = String(req.body?.rawText || '').trim();
    const fileDataUrl = String(req.body?.fileDataUrl || '').trim();
    if (!rawText && !fileDataUrl) {
      return res.status(400).json({ error: 'Notice text, PDF, or image is required.' });
    }
    const parts = [];
    if (fileDataUrl && fileDataUrl.includes(',')) {
      const [meta, base64] = fileDataUrl.split(',');
      const mimeType = meta.match(/data:(.*?);/)?.[1] || 'application/pdf';
      parts.push({ inlineData: { mimeType, data: base64 } });
    }
    parts.push({
      text: `Extract structured details from this PSIT Kanpur notice (from the attached PDF/image and/or text). Never guess eligibility if it is not explicitly stated.
Notice text:
"""${rawText || 'See attached PDF/image document.'}"""

Return ONLY valid JSON:
{
  "title": "clear concise notice title",
  "summary": "2-sentence student-friendly summary",
  "category": "one of: Examinations, Scholarships, Placements, Events & Clubs, Academic Calendar, General",
  "deadline": "explicit deadline date/time or 'None stated'",
  "targetBranches": ["e.g. CSE, CSE (AI), CSE (AI & ML), IT, ECE, ME, All Branches"],
  "targetYears": ["e.g. 1st Year, 2nd Year, 3rd Year, 4th Year, All Years"],
  "eligibilityUnclear": true or false,
  "reminderMessage": "1 short urgent reminder sentence tailored to the concerned branches and deadline"
}`,
    });
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: parts,
    });
    res.json(parseJsonResponse(response.text || '{}'));
  } catch (err) {
    console.error('notices/extract error:', err);
    res.status(err.status || 500).json({ error: err.message || 'Notice extraction failed.' });
  }
});

app.get('*', (_req, res) => {
  res.sendFile(path.join(__dirname, 'dist', 'index.html'));
});

const port = Number(process.env.PORT || 8080);
const host = process.env.K_SERVICE ? '0.0.0.0' : '127.0.0.1';
app.listen(port, host, () => {
  console.log(`Peerly server listening on http://localhost:${port}`);
});
