import { cmd, dbReady } from './redis';
// Website sections managed from the admin panel. Built-in sections can be enabled/disabled/reordered; custom ones are fully editable.
export const BUILTIN = [['experience', 'Listening. Thinking. Speaking.'], ['features', 'What Jini can do'], ['how', 'How it works'], ['trial', 'Free for 7 days. Then subscribe.']];
export const defaults = () => BUILTIN.map(([key, title]) => ({ id: 'b_' + key, type: 'builtin', key, title, enabled: true }));
export async function getSections() {
  if (!dbReady()) return defaults();
  try { const v = await cmd(['GET', 'cms:sections']), a = v ? JSON.parse(v) : null; return Array.isArray(a) && a.length ? a : defaults(); } catch { return defaults(); }
}
export const saveSections = (a) => cmd(['SET', 'cms:sections', JSON.stringify(a)]);
