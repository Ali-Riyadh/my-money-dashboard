// Optional PIN screen. The PIN itself is never stored, only a slow salted hash of it.
// It is a screen lock, not encryption: losing the PIN can never destroy the records.
import { KEY } from './model.js';
const K = KEY + '-lock', ROUNDS = 310000, hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const get = () => { try { return JSON.parse(localStorage.getItem(K)); } catch (e) { return null; } };
const set = v => localStorage.setItem(K, JSON.stringify(v));
export const supported = () => { try { localStorage.length; return !!(crypto && crypto.subtle); } catch (e) { return false; } };
export const isOn = () => !!get();
export const delay = () => (get() || {}).after || 0;

async function hash(text, salt, rounds) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(text), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: rounds }, key, 256));
}
export async function turnOn(pin, after, digits) {
  const salt = hex(crypto.getRandomValues(new Uint8Array(16))), A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  // Letters and digits, or for Arabic a longer code of digits only
  const code = digits ? [...crypto.getRandomValues(new Uint32Array(16))].map(x => x % 10).join('') : [...crypto.getRandomValues(new Uint8Array(12))].map(x => A[x % 32]).join('');
  set({ v: 2, salt, rounds: ROUNDS, pin: await hash(pin, salt, ROUNDS), code: await hash(code, salt, ROUNDS), after, fails: 0, until: 0 });
  return code.match(/.{4}/g).join('-');
}
export const turnOff = () => localStorage.removeItem(K);
// Fingerprint or face: only whether it is on. The phone does the check and never shares the fingerprint or face with the app.
export const bio = () => !!(get() || {}).bio;
export const setBio = on => set({ ...get(), bio: on });
// Before 4.2.1 every new PIN waited 1 minute before locking, without asking. Once, change that to locking right away.
export function upgrade() { const l = get(); if (l && !l.v) set({ ...l, v: 2, after: l.after === 60 ? 0 : l.after }); }
export const setDelay = after => set({ ...get(), after });
export const waitLeft = () => Math.max(0, Math.ceil(((get() || {}).until - Date.now()) / 1000) || 0);
/* Checks a PIN or recovery code. Wrong tries are stored, so reloading the page does not reset the wait. */
export async function check(text, kind = 'pin') {
  const l = get(); if (!l) return true; if (waitLeft()) return false;
  const ok = await hash(kind === 'code' ? text.toUpperCase().replace(/[^A-Z0-9]/g, '') : text, l.salt, l.rounds) === l[kind], fails = ok ? 0 : l.fails + 1;
  set({ ...l, fails, until: fails >= 5 ? Date.now() + Math.min(3600, 30 * 2 ** (fails - 5)) * 1000 : 0 });
  return ok;
}
