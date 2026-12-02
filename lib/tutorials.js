import { cmd, dbReady } from './redis';
import site from '@/content/site.json';
// Admin-managed tutorials, stored in Redis (cms:tutorials), so changes appear on the website instantly with no redeploy.
// Tutorials that already exist in content/site.json (the old GitHub-based list) keep showing until they are imported or hidden.
export const DEFAULT_CATS = ['Getting Started', 'Voice and Wake Word', 'Features', 'Troubleshooting', 'Advanced'];
const KEY = 'cms:tutorials', EMPTY = () => ({ categories: [...DEFAULT_CATS], items: [], imported: [] });
export const parseYouTube = (u) => (String(u || '').trim().match(/^https:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:[^#\s]*&)?v=|embed\/|shorts\/)|youtube-nocookie\.com\/embed\/|youtu\.be\/)([\w-]{11})(?:[?&#/][^\s]*)?$/i) || [])[1] || '';
const clean = (s, n) => String(s ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f<>]/g, '').trim().slice(0, n);
export async function loadTutorials() { try { const v = await cmd(['GET', KEY]); return v ? { ...EMPTY(), ...JSON.parse(v) } : EMPTY(); } catch { return EMPTY(); } }
let memo = { at: 0, doc: null };
export const clearTutorialMemo = () => { memo = { at: 0, doc: null }; };
export const saveTutorials = async (doc) => { await cmd(['SET', KEY, JSON.stringify(doc)]); clearTutorialMemo(); };
export const legacyTutorials = () => (site.tutorials || []).filter((t) => t && t.videoId).map((t) => ({ id: 'legacy-' + t.id, legacyId: t.id, title: String(t.title || ''), videoId: t.videoId, published: !!t.published }));
// Validates the fields an admin can set. The video link is parsed into a video id; anything that is not a YouTube link is refused.
export function sanitizeItem(b, categories) {
  const title = clean(b.title, 120), description = clean(b.description, 1000), videoId = parseYouTube(b.url), category = clean(b.category, 40);
  if (!title) return { error: 'Enter a video title.' };
  if (!videoId) return { error: 'Enter a valid YouTube video link (youtube.com/watch?v=…, youtu.be/… or a Shorts link).' };
  if (!categories.includes(category)) return { error: 'Choose a category.' };
  return { v: { title, description, videoId, url: 'https://www.youtube.com/watch?v=' + videoId, category, published: b.published === true } };
}
// What visitors see: only PUBLISHED tutorials. Never includes drafts.
export async function publicTutorials() {
  if (!dbReady()) return { categories: [], items: legacyTutorials().filter((t) => t.published) };
  if (!memo.doc || Date.now() - memo.at > 4000) memo = { at: Date.now(), doc: await loadTutorials() };
  const d = memo.doc, managed = d.items.filter((t) => t.published).map((t) => ({ id: t.id, title: t.title, description: t.description || '', videoId: t.videoId, category: t.category, thumb: t.thumbAt ? `/api/tutorial-thumb/${t.id}?v=${t.thumbAt}` : '' }));
  const seen = new Set([...d.items.map((t) => t.videoId), ...(d.imported || [])]);
  const old = legacyTutorials().filter((t) => t.published && !seen.has(t.videoId) && !(d.imported || []).includes(t.legacyId)).map((t) => ({ id: t.id, title: t.title, description: '', videoId: t.videoId, category: '', thumb: '' }));
  const used = new Set(managed.map((t) => t.category).filter(Boolean));
  return { categories: d.categories.filter((c) => used.has(c)), items: [...managed, ...old] };
}
