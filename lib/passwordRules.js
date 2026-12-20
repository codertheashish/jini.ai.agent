// Sign-up validation rules. ONE source of truth: the Create Account page (to guide the visitor) and POST /api/auth/register (the real check) both import this file.
export const PW_MIN = 6, PW_MAX = 128, PW_DIGITS = 2, PW_SYMBOLS = 2, NAME_MIN = 2, NAME_MAX = 60;
const norm = (p) => String(p ?? '').normalize('NFC');
export const countDigits = (p) => (norm(p).match(/[0-9]/g) || []).length;
// A "special symbol" is any character that is not a letter, accent mark, digit or whitespace: @ # $ ! % & * _ - + . , ? and so on.
export const countSymbols = (p) => (norm(p).match(/[^\p{L}\p{M}\p{N}\s]/gu) || []).length;
export function passwordChecks(pw) {
  const s = norm(pw);
  return [
    { id: 'len', label: `At least ${PW_MIN} characters`, ok: [...s].length >= PW_MIN },
    { id: 'num', label: `At least ${PW_DIGITS} numbers (0-9)`, ok: countDigits(s) >= PW_DIGITS },
    { id: 'sym', label: `At least ${PW_SYMBOLS} special symbols (for example @ # $ !)`, ok: countSymbols(s) >= PW_SYMBOLS },
  ];
}
export function validatePassword(pw) {
  if (typeof pw !== 'string' || !pw) return { ok: false, errors: ['Enter a password.'] };
  if ([...pw].length > PW_MAX) return { ok: false, errors: [`Password must be at most ${PW_MAX} characters.`] };
  const errors = passwordChecks(pw).filter((c) => !c.ok).map((c) => `Password needs: ${c.label.charAt(0).toLowerCase() + c.label.slice(1)}.`);
  return { ok: errors.length === 0, errors };
}
export function validateName(raw) {
  if (typeof raw !== 'string') return { ok: false, error: 'Enter your full name.' };
  const value = raw.normalize('NFKC').replace(/\s+/g, ' ').trim();
  if (!value) return { ok: false, error: 'Enter your full name.' };
  if ([...value].length < NAME_MIN) return { ok: false, error: 'Your name must be at least 2 letters.' };
  if ([...value].length > NAME_MAX) return { ok: false, error: `Your name must be at most ${NAME_MAX} characters.` };
  if (!/^\p{L}[\p{L}\p{M}.'’ -]*$/u.test(value)) return { ok: false, error: 'Use letters only in your name (spaces, . \' and - are fine).' };
  return { ok: true, value };
}
export function validateEmail(raw) {
  if (typeof raw !== 'string') return { ok: false, error: 'Enter your email address.' };
  const value = raw.trim().toLowerCase(); // case-insensitive: Name@Gmail.com and name@gmail.com are the same account
  if (!value) return { ok: false, error: 'Enter your email address.' };
  if (value.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value)) return { ok: false, error: 'Enter a valid email address, like name@example.com.' };
  return { ok: true, value };
}
