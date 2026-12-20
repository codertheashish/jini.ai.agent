// Pure "does this subscription record grant access right now?" check, kept in its own file so both payments and Sheets can use it (no import cycle).
import { nowMs } from './trial';
export const GRACE = 3 * 864e5;
export function hasAccess(s, now = nowMs()) {
  if (!s) return false; if (s.kind === 'lifetime') return s.status === 'active';
  if (s.kind === 'prepaid') return s.status === 'active' && !!s.currentEnd && s.currentEnd > now; // one-time prepaid month/year: ends exactly at currentEnd, no grace, no automatic renewal
  return ['active', 'cancelling', 'halted'].includes(s.status) && !!s.currentEnd && s.currentEnd + GRACE > now; // GRACE covers a renewal that is a few hours late
}
