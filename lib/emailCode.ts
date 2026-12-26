/** The sign-in code that comes by email: what is typed or pasted on the way to it (components/Account.tsx). */
import { toLatinDigits } from './i18n';

/** Has to match *Email OTP length* in Supabase (docs/email-sign-in.md). */
export const CODE_LENGTH = 6;
/** Supabase sends one address nothing sooner. */
export const RESEND_MS = 60000;
/** How long a code works. */
export const CODE_LIFE_MS = 3600000;

/** Without the spaces and direction marks that keyboards, autofill and copying leave in an address. */
export const cleanEmail = (typed: string): string => typed.replace(/[\s\u200B-\u200F\u202A-\u202E\u2066-\u2069]/g, '').toLowerCase();

export const looksLikeEmail = (address: string): boolean => /^[^@]+@[^@.]+(\.[^@.]+)+$/.test(address);

/** The digits typed so far, in either script. */
export const codeDigits = (typed: string): string => toLatinDigits(typed).replace(/\D/g, '').slice(0, CODE_LENGTH);

/** The code in a copied text: a run of exactly six digits, also written as 123 456. */
export const codeIn = (text: string): string | null =>
  toLatinDigits(text).match(/(?<!\d)(\d{3})[ -]?(\d{3})(?!\d)/)?.slice(1).join('') ?? null;
